const mockPrismaClient = {
  messageTemplate: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    upsert: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  messageRule: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  messageLog: {
    create: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
  },
  rosterMember: { findMany: jest.fn() },
  serviceTime: { findUnique: jest.fn() },
};

jest.mock("../config/database", () => ({
  $prismaClient: mockPrismaClient,
}));

const mockIsConnected = jest.fn();
const mockSendText = jest.fn();
const mockCheckNumberExists = jest.fn();

jest.mock("../src/infrastructure/whatsapp/WhatsAppServiceClient", () => ({
  WhatsAppServiceClient: {
    isConnected: (...args: unknown[]) => mockIsConnected(...args),
    sendText: (...args: unknown[]) => mockSendText(...args),
    checkNumberExists: (...args: unknown[]) => mockCheckNumberExists(...args),
  },
}));

import { FastifyRequest } from "fastify";
import { MessageAdapters, runSendLoop, dispatchMessageSend } from "../src/interfaces/adapters/messageAdapters";

// Campos lidos do rol em todo envio: os de contato + o necessario pra checar
// a autorizacao do visitante (LGPD).
const RECIPIENT_SELECT = {
  id: true,
  name: true,
  phone: true,
  status: true,
  visitorFollowUp: { select: { consentToContact: true } },
};

function fakeToken(userId: string) {
  const header = Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: userId })).toString("base64url");
  return `${header}.${payload}.sig`;
}

function makeRequest(
  role: string,
  overrides: {
    params?: Record<string, string>;
    body?: Record<string, unknown>;
    activeChurchId?: string;
  } = {},
): FastifyRequest {
  return {
    headers: { authorization: `Bearer ${fakeToken("user-1")}` },
    churchContext: {
      activeChurchId: overrides.activeChurchId ?? "church-1",
      role,
      roles: [],
    },
    params: overrides.params ?? {},
    body: overrides.body ?? {},
  } as unknown as FastifyRequest;
}

describe("MessageAdapters - privilege gate (7.4)", () => {
  let adapters: MessageAdapters;

  beforeEach(() => {
    jest.clearAllMocks();
    adapters = new MessageAdapters();
  });

  const cases: [string, () => Promise<unknown>][] = [
    ["listTemplates", () => adapters.listTemplates(makeRequest("MEMBRO"))],
    ["createTemplate", () => adapters.createTemplate(makeRequest("MEMBRO", { body: { name: "x", body: "y" } }))],
    ["updateTemplate", () => adapters.updateTemplate(makeRequest("MEMBRO", { params: { id: "t1" } }))],
    ["deleteTemplate", () => adapters.deleteTemplate(makeRequest("MEMBRO", { params: { id: "t1" } }))],
    ["listRules", () => adapters.listRules(makeRequest("MEMBRO"))],
    [
      "createRule",
      () =>
        adapters.createRule(
          makeRequest("MEMBRO", {
            body: { serviceTimeId: "s1", templateId: "t1", audience: "ALL", offsetMinutes: 0 },
          }),
        ),
    ],
    ["updateRule", () => adapters.updateRule(makeRequest("MEMBRO", { params: { id: "r1" } }))],
    ["deleteRule", () => adapters.deleteRule(makeRequest("MEMBRO", { params: { id: "r1" } }))],
    ["listLogs", () => adapters.listLogs(makeRequest("MEMBRO"))],
    [
      "sendNow",
      () => adapters.sendNow(makeRequest("MEMBRO", { body: { templateId: "t1", audience: "ALL" } })),
    ],
    ["preview", () => adapters.preview(makeRequest("MEMBRO", { body: { audience: "ALL" } }))],
  ];

  it.each(cases)("%s rejects a non-privileged MEMBRO", async (_name, call) => {
    await expect(call()).rejects.toThrow("Apenas pastores ou administradores podem gerenciar mensagens");
    // Nada de leitura/escrita no banco deve acontecer antes do gate.
    expect(mockPrismaClient.messageTemplate.findMany).not.toHaveBeenCalled();
    expect(mockPrismaClient.messageRule.findMany).not.toHaveBeenCalled();
  });
});

describe("MessageAdapters - suggested template copies", () => {
  let adapters: MessageAdapters;

  beforeEach(() => {
    jest.clearAllMocks();
    adapters = new MessageAdapters();
  });

  it("creates the first suggested template as a tenant-scoped copy", async () => {
    const saved = {
      id: "template-visitor",
      crunchId: "church-1",
      suggestionKey: "visitor_welcome",
      name: "Boas-vindas a visitantes",
      body: "Olá {nome}, seja bem-vindo!",
    };
    mockPrismaClient.messageTemplate.upsert.mockResolvedValue(saved);

    const result = await adapters.createTemplate(
      makeRequest("PASTOR", {
        body: {
          suggestionKey: "visitor_welcome",
          name: "Boas-vindas a visitantes",
          body: "Olá {nome}, seja bem-vindo!",
        },
      }),
    );

    expect(result).toEqual(saved);
    expect(mockPrismaClient.messageTemplate.upsert).toHaveBeenCalledWith({
      where: {
        crunchId_suggestionKey: {
          crunchId: "church-1",
          suggestionKey: "visitor_welcome",
        },
      },
      create: {
        crunchId: "church-1",
        suggestionKey: "visitor_welcome",
        name: "Boas-vindas a visitantes",
        body: "Olá {nome}, seja bem-vindo!",
      },
      update: {},
    });
  });

  it("returns an existing edited copy without overwriting its name or body", async () => {
    const edited = {
      id: "template-service",
      crunchId: "church-1",
      suggestionKey: "service_notice",
      name: "Aviso especial de domingo",
      body: "Conteúdo revisado pela igreja.",
    };
    mockPrismaClient.messageTemplate.upsert.mockResolvedValue(edited);

    const result = await adapters.createTemplate(
      makeRequest("ADMIN", {
        body: {
          suggestionKey: "service_notice",
          name: "Aviso de culto",
          body: "Texto inicial do catálogo.",
        },
      }),
    );

    expect(result).toEqual(edited);
    expect(mockPrismaClient.messageTemplate.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: {} }),
    );
  });

  it("rejects unknown suggestion keys before touching the database", async () => {
    await expect(
      adapters.createTemplate(
        makeRequest("PASTOR", {
          body: { suggestionKey: "unknown", name: "Modelo", body: "Texto" },
        }),
      ),
    ).rejects.toThrow();

    expect(mockPrismaClient.messageTemplate.upsert).not.toHaveBeenCalled();
    expect(mockPrismaClient.messageTemplate.create).not.toHaveBeenCalled();
  });

  it("uses the active church in the stable key lookup, isolating copies by tenant", async () => {
    const tenantCopy = {
      id: "template-church-2",
      crunchId: "church-2",
      suggestionKey: "birthday",
      name: "Aniversário da igreja 2",
      body: "Feliz aniversário!",
    };
    mockPrismaClient.messageTemplate.upsert.mockResolvedValue(tenantCopy);

    const result = await adapters.createTemplate(
      makeRequest("PASTOR", {
        activeChurchId: "church-2",
        body: { suggestionKey: "birthday", name: "Aniversário", body: "Parabéns, {nome}!" },
      }),
    );

    expect(result).toEqual(tenantCopy);
    expect(mockPrismaClient.messageTemplate.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          crunchId_suggestionKey: { crunchId: "church-2", suggestionKey: "birthday" },
        },
        create: expect.objectContaining({ crunchId: "church-2" }),
      }),
    );
  });

  it("keeps legacy create, update and delete keyless and tenant-owned", async () => {
    mockPrismaClient.messageTemplate.create.mockResolvedValue({
      id: "legacy-template",
      crunchId: "church-1",
      name: "Manual",
      body: "Mensagem manual",
    });
    mockPrismaClient.messageTemplate.findUnique.mockResolvedValue({
      id: "legacy-template",
      crunchId: "church-1",
      name: "Manual",
      body: "Mensagem manual",
    });
    mockPrismaClient.messageTemplate.update.mockResolvedValue({ id: "legacy-template" });

    await adapters.createTemplate(
      makeRequest("PASTOR", { body: { name: "Manual", body: "Mensagem manual" } }),
    );
    await adapters.updateTemplate(
      makeRequest("PASTOR", {
        params: { id: "legacy-template" },
        body: { name: "Manual editado" },
      }),
    );
    await adapters.deleteTemplate(
      makeRequest("PASTOR", { params: { id: "legacy-template" } }),
    );

    expect(mockPrismaClient.messageTemplate.create).toHaveBeenCalledWith({
      data: { crunchId: "church-1", name: "Manual", body: "Mensagem manual" },
    });
    expect(mockPrismaClient.messageTemplate.update).toHaveBeenCalledWith({
      where: { id: "legacy-template" },
      data: { name: "Manual editado" },
    });
    expect(mockPrismaClient.messageTemplate.delete).toHaveBeenCalledWith({
      where: { id: "legacy-template" },
    });
    expect(mockPrismaClient.messageTemplate.upsert).not.toHaveBeenCalled();
  });
});

describe("MessageAdapters - sendNow connection gate", () => {
  let adapters: MessageAdapters;

  beforeEach(() => {
    jest.clearAllMocks();
    adapters = new MessageAdapters();
  });

  it("throws when WhatsApp is not connected, without creating a log", async () => {
    mockIsConnected.mockResolvedValue(false);

    await expect(
      adapters.sendNow(makeRequest("PASTOR", { body: { templateId: "t1", audience: "ALL" } })),
    ).rejects.toThrow("WhatsApp não conectado - conecte a igreja antes de enviar mensagens");

    expect(mockPrismaClient.messageLog.create).not.toHaveBeenCalled();
    expect(mockSendText).not.toHaveBeenCalled();
  });
});

describe("dispatchMessageSend / runSendLoop (7.1, 7.3)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("resolves the MEMBER audience, substitutes {nome}, and counts a missing phone as a failure", async () => {
    mockPrismaClient.messageTemplate.findUnique.mockResolvedValue({
      id: "t1",
      crunchId: "church-1",
      name: "Pós-culto",
      body: "Oi {nome}, foi bom te ver hoje!",
    });
    mockPrismaClient.rosterMember.findMany.mockResolvedValue([
      { name: "Maria Teste", phone: "11999998888" },
      { name: "Pastor Demo", phone: null },
    ]);
    mockPrismaClient.messageLog.create.mockResolvedValue({ id: "log-1", status: "PROCESSING" });
    mockCheckNumberExists.mockResolvedValue(true);
    mockSendText.mockResolvedValue(undefined);

    const dispatchPromise = dispatchMessageSend({
      crunchId: "church-1",
      templateId: "t1",
      audience: "MEMBER",
    });

    const log = await dispatchPromise;
    expect(log.id).toBe("log-1");
    expect(mockPrismaClient.rosterMember.findMany).toHaveBeenCalledWith({
      where: { crunchId: "church-1", status: { in: ["MEMBER"] } },
      select: RECIPIENT_SELECT,
    });
    expect(mockPrismaClient.messageLog.create).toHaveBeenCalledWith({
      data: {
        crunchId: "church-1",
        templateId: "t1",
        templateName: "Pós-culto",
        ruleId: null,
        audience: "MEMBER",
        status: "PROCESSING",
        totalCount: 2,
      },
    });

    // runSendLoop roda em segundo plano (void, nao aguardado) - drena os timers
    // (delay de 1.5s entre envios) ate ela terminar.
    await jest.runAllTimersAsync();

    expect(mockSendText).toHaveBeenCalledTimes(1);
    expect(mockSendText).toHaveBeenCalledWith("church-1", "11999998888", "Oi Maria Teste, foi bom te ver hoje!");

    const updateCalls = mockPrismaClient.messageLog.update.mock.calls;
    const countsUpdates = updateCalls.filter((c) => c[0].data.successCount !== undefined);
    expect(countsUpdates.at(-1)[0]).toEqual({
      where: { id: "log-1" },
      data: { successCount: 1, failedCount: 1 },
    });

    const finalUpdate = updateCalls[updateCalls.length - 1];
    expect(finalUpdate[0]).toMatchObject({ where: { id: "log-1" }, data: { status: "DONE" } });
  });

  it("counts a WhatsApp send error as a failure without stopping the loop", async () => {
    mockCheckNumberExists.mockResolvedValue(true);
    mockSendText.mockRejectedValueOnce(new Error("numero invalido"));

    const loopPromise = runSendLoop("log-2", "church-1", "Oi {nome}", [
      { id: "roster-a", name: "A", phone: "111" },
      { id: "roster-b", name: "B", phone: "222" },
    ]);
    await jest.runAllTimersAsync();
    await loopPromise;

    expect(mockSendText).toHaveBeenCalledTimes(2);
    const finalUpdate = mockPrismaClient.messageLog.update.mock.calls.at(-1)[0];
    expect(finalUpdate).toEqual({ where: { id: "log-2" }, data: { status: "DONE", finishedAt: expect.any(Date) } });
    const countsUpdates = mockPrismaClient.messageLog.update.mock.calls.filter(
      (c) => c[0].data.successCount !== undefined,
    );
    expect(countsUpdates.at(-1)[0].data).toEqual({ successCount: 1, failedCount: 1 });
  });

  it("counts a number that doesn't exist on WhatsApp as a failure without calling sendText", async () => {
    mockCheckNumberExists.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    mockSendText.mockResolvedValue(undefined);

    const loopPromise = runSendLoop("log-4", "church-1", "Oi {nome}", [
      { id: "roster-a", name: "A", phone: "111" },
      { id: "roster-b", name: "B", phone: "222" },
    ]);
    await jest.runAllTimersAsync();
    await loopPromise;

    expect(mockCheckNumberExists).toHaveBeenNthCalledWith(1, "church-1", "111");
    expect(mockCheckNumberExists).toHaveBeenNthCalledWith(2, "church-1", "222");
    expect(mockSendText).toHaveBeenCalledTimes(1);
    expect(mockSendText).toHaveBeenCalledWith("church-1", "222", "Oi B");
    const countsUpdates = mockPrismaClient.messageLog.update.mock.calls.filter(
      (c) => c[0].data.successCount !== undefined,
    );
    expect(countsUpdates.at(-1)[0].data).toEqual({ successCount: 1, failedCount: 1 });
  });

  it("resolves ALL audience as VISITOR + MEMBER, never FORMER", async () => {
    mockPrismaClient.messageTemplate.findUnique.mockResolvedValue({
      id: "t1",
      crunchId: "church-1",
      body: "Ola {nome}",
    });
    mockPrismaClient.rosterMember.findMany.mockResolvedValue([]);
    mockPrismaClient.messageLog.create.mockResolvedValue({ id: "log-3", status: "PROCESSING" });

    await dispatchMessageSend({ crunchId: "church-1", templateId: "t1", audience: "ALL" });

    expect(mockPrismaClient.rosterMember.findMany).toHaveBeenCalledWith({
      where: { crunchId: "church-1", status: { in: ["VISITOR", "MEMBER"] } },
      select: RECIPIENT_SELECT,
    });
  });

  it("rejects a template that belongs to another church", async () => {
    mockPrismaClient.messageTemplate.findUnique.mockResolvedValue({ id: "t1", crunchId: "church-OTHER" });

    await expect(
      dispatchMessageSend({ crunchId: "church-1", templateId: "t1", audience: "ALL" }),
    ).rejects.toThrow("Modelo de mensagem não encontrado");
    expect(mockPrismaClient.messageLog.create).not.toHaveBeenCalled();
  });

  // 11.1 SELECTED resolve exatamente os IDs dados, rejeita ID de outra igreja
  it("resolves exactly the given roster member IDs for SELECTED and creates MessageLogRecipient rows", async () => {
    mockPrismaClient.messageTemplate.findUnique.mockResolvedValue({
      id: "t1",
      crunchId: "church-1",
      body: "Oi {nome}",
    });
    mockPrismaClient.rosterMember.findMany.mockResolvedValue([
      { id: "roster-1", name: "Ana", phone: "111" },
      { id: "roster-2", name: "Beto", phone: "222" },
    ]);
    mockPrismaClient.messageLog.create.mockResolvedValue({ id: "log-selected", status: "PROCESSING" });

    await dispatchMessageSend({
      crunchId: "church-1",
      templateId: "t1",
      audience: "SELECTED",
      recipientIds: ["roster-1", "roster-2"],
    });

    expect(mockPrismaClient.rosterMember.findMany).toHaveBeenCalledWith({
      where: { id: { in: ["roster-1", "roster-2"] }, crunchId: "church-1" },
      select: RECIPIENT_SELECT,
    });
    expect(mockPrismaClient.messageLog.create).toHaveBeenCalledWith({
      data: {
        crunchId: "church-1",
        templateId: "t1",
        ruleId: null,
        audience: "SELECTED",
        status: "PROCESSING",
        totalCount: 2,
        recipients: { create: [{ rosterMemberId: "roster-1" }, { rosterMemberId: "roster-2" }] },
      },
    });
  });

  it("rejects a SELECTED send when a recipient ID doesn't resolve to a roster member of the caller's church", async () => {
    mockPrismaClient.messageTemplate.findUnique.mockResolvedValue({ id: "t1", crunchId: "church-1", body: "Oi" });
    // So um dos dois IDs resolve - o outro e de outra igreja (ou nao existe).
    mockPrismaClient.rosterMember.findMany.mockResolvedValue([{ id: "roster-1", name: "Ana", phone: "111" }]);

    await expect(
      dispatchMessageSend({
        crunchId: "church-1",
        templateId: "t1",
        audience: "SELECTED",
        recipientIds: ["roster-1", "roster-from-other-church"],
      }),
    ).rejects.toThrow("Um ou mais destinatários selecionados não pertencem ao rol desta igreja");
    expect(mockPrismaClient.messageLog.create).not.toHaveBeenCalled();
  });
});

describe("MessageAdapters - sendNow SELECTED validation", () => {
  let adapters: MessageAdapters;

  beforeEach(() => {
    jest.clearAllMocks();
    adapters = new MessageAdapters();
    mockIsConnected.mockResolvedValue(true);
  });

  it("rejects SELECTED with an empty recipientIds list before touching the database", async () => {
    await expect(
      adapters.sendNow(
        makeRequest("PASTOR", { body: { templateId: "t1", audience: "SELECTED", recipientIds: [] } }),
      ),
    ).rejects.toThrow();
    expect(mockPrismaClient.messageLog.create).not.toHaveBeenCalled();
  });

  it("rejects SELECTED with no recipientIds field at all", async () => {
    await expect(
      adapters.sendNow(makeRequest("PASTOR", { body: { templateId: "t1", audience: "SELECTED" } })),
    ).rejects.toThrow();
    expect(mockPrismaClient.messageLog.create).not.toHaveBeenCalled();
  });
});

describe("MessageAdapters - rule ownership validation", () => {
  let adapters: MessageAdapters;

  beforeEach(() => {
    jest.clearAllMocks();
    adapters = new MessageAdapters();
  });

  it("rejects creating a rule against a ServiceTime from another church", async () => {
    mockPrismaClient.serviceTime.findUnique.mockResolvedValue({ id: "s1", crunchId: "church-OTHER" });

    await expect(
      adapters.createRule(
        makeRequest("PASTOR", {
          body: { serviceTimeId: "s1", templateId: "t1", audience: "ALL", offsetMinutes: 30 },
        }),
      ),
    ).rejects.toThrow("Culto não encontrado");
    expect(mockPrismaClient.messageRule.create).not.toHaveBeenCalled();
  });

  it("creates a rule when ServiceTime and template both belong to the caller's church", async () => {
    mockPrismaClient.serviceTime.findUnique.mockResolvedValue({ id: "s1", crunchId: "church-1" });
    mockPrismaClient.messageTemplate.findUnique.mockResolvedValue({ id: "t1", crunchId: "church-1" });
    mockPrismaClient.messageRule.create.mockResolvedValue({ id: "r1" });

    const result = await adapters.createRule(
      makeRequest("PASTOR", {
        body: { serviceTimeId: "s1", templateId: "t1", audience: "VISITOR", offsetMinutes: 30 },
      }),
    );

    expect(result).toEqual({ id: "r1" });
    expect(mockPrismaClient.messageRule.create).toHaveBeenCalledWith({
      data: {
        crunchId: "church-1",
        serviceTimeId: "s1",
        templateId: "t1",
        audience: "VISITOR",
        offsetMinutes: 30,
        isActive: true,
      },
    });
  });
});

describe("Autorização de contato dos visitantes (LGPD)", () => {
  const visitorWithoutConsent = {
    id: "v1",
    name: "Visitante Sem Ok",
    phone: "111",
    status: "VISITOR",
    visitorFollowUp: { consentToContact: false },
  };
  const visitorWithoutFollowUp = {
    id: "v2",
    name: "Visitante Sem Ficha",
    phone: "222",
    status: "VISITOR",
    visitorFollowUp: null,
  };
  const visitorWithConsent = {
    id: "v3",
    name: "Visitante Ok",
    phone: "333",
    status: "VISITOR",
    visitorFollowUp: { consentToContact: true },
  };
  const member = { id: "m1", name: "Membro", phone: null, status: "MEMBER", visitorFollowUp: null };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockPrismaClient.messageTemplate.findUnique.mockResolvedValue({
      id: "t1",
      crunchId: "church-1",
      body: "Oi {nome}",
    });
    mockPrismaClient.messageLog.create.mockImplementation(async ({ data }) => ({ id: "log-x", ...data }));
    mockCheckNumberExists.mockResolvedValue(true);
    mockSendText.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    // Drena o envio em segundo plano (delay entre mensagens).
    await jest.runAllTimersAsync();
    jest.useRealTimers();
  });

  it("dispatchMessageSend (envio manual e regras) deixa de fora visitantes sem autorização", async () => {
    mockPrismaClient.rosterMember.findMany.mockResolvedValue([
      visitorWithoutConsent,
      visitorWithoutFollowUp,
      visitorWithConsent,
      member,
    ]);

    const log = await dispatchMessageSend({
      crunchId: "church-1",
      templateId: "t1",
      audience: "ALL",
      ruleId: "rule-1",
    });

    expect(log.totalCount).toBe(2);
    expect(mockPrismaClient.messageLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ ruleId: "rule-1", totalCount: 2 }),
    });
  });

  it("SELECTED também ignora o visitante sem autorização, mesmo escolhido a dedo", async () => {
    mockPrismaClient.rosterMember.findMany.mockResolvedValue([visitorWithoutConsent, visitorWithConsent]);

    await dispatchMessageSend({
      crunchId: "church-1",
      templateId: "t1",
      audience: "SELECTED",
      recipientIds: ["v1", "v3"],
    });

    expect(mockPrismaClient.messageLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        totalCount: 1,
        recipients: { create: [{ rosterMemberId: "v3" }] },
      }),
    });
  });

  it("preview devolve a contagem de quem recebe e de quem ficou de fora", async () => {
    mockPrismaClient.rosterMember.findMany.mockResolvedValue([
      visitorWithoutConsent,
      visitorWithoutFollowUp,
      visitorWithConsent,
      member,
    ]);
    const adapters = new MessageAdapters();

    const result = await adapters.preview(makeRequest("PASTOR", { body: { audience: "ALL" } }));

    expect(result).toEqual({ recipients: 2, excludedWithoutConsent: 2, withoutPhone: 1 });
    expect(mockPrismaClient.rosterMember.findMany).toHaveBeenCalledWith({
      where: { crunchId: "church-1", status: { in: ["VISITOR", "MEMBER"] } },
      select: RECIPIENT_SELECT,
    });
    expect(mockPrismaClient.messageLog.create).not.toHaveBeenCalled();
    expect(mockSendText).not.toHaveBeenCalled();
  });

  it("preview usa a igreja ativa e só o público pedido", async () => {
    mockPrismaClient.rosterMember.findMany.mockResolvedValue([visitorWithConsent]);
    const adapters = new MessageAdapters();

    const result = await adapters.preview(
      makeRequest("ADMIN", { body: { audience: "VISITOR" }, activeChurchId: "church-2" }),
    );

    expect(result).toEqual({ recipients: 1, excludedWithoutConsent: 0, withoutPhone: 0 });
    expect(mockPrismaClient.rosterMember.findMany).toHaveBeenCalledWith({
      where: { crunchId: "church-2", status: { in: ["VISITOR"] } },
      select: RECIPIENT_SELECT,
    });
  });

  it("preview de SELECTED sem ninguém marcado devolve zero sem consultar o banco", async () => {
    const adapters = new MessageAdapters();

    const result = await adapters.preview(
      makeRequest("PASTOR", { body: { audience: "SELECTED", recipientIds: [] } }),
    );

    expect(result).toEqual({ recipients: 0, excludedWithoutConsent: 0, withoutPhone: 0 });
    expect(mockPrismaClient.rosterMember.findMany).not.toHaveBeenCalled();
  });

  it("preview rejeita público inválido", async () => {
    const adapters = new MessageAdapters();
    await expect(
      adapters.preview(makeRequest("PASTOR", { body: { audience: "BIRTHDAY" } })),
    ).rejects.toThrow();
  });
});
