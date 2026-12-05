const mockPrismaClient = {
  user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
  crunch: { update: jest.fn() },
  churchMembership: { findMany: jest.fn().mockResolvedValue([]) },
};

const mockKeycloakCreateUser = jest.fn();
const mockKeycloakDeleteUser = jest.fn();

jest.mock("../config/database", () => ({
  $prismaClient: mockPrismaClient,
}));

jest.mock("../src/infrastructure/identity/KeycloakProvider", () => ({
  KeycloakProvider: jest.fn().mockImplementation(() => ({
    createUser: mockKeycloakCreateUser,
    deleteUser: mockKeycloakDeleteUser,
  })),
}));

const mockMkdir = jest.fn().mockResolvedValue(undefined);
const mockWriteFile = jest.fn().mockResolvedValue(undefined);

jest.mock("node:fs/promises", () => ({
  mkdir: (...args: unknown[]) => mockMkdir(...args),
  writeFile: (...args: unknown[]) => mockWriteFile(...args),
}));

import { FastifyRequest } from "fastify";
import { formatChurch, UserAdapters } from "../src/interfaces/adapters/userAdapters";
import { DomainError } from "../src/domain/value-objects/utils/DomainError";

function fakeToken(userId: string) {
  const header = Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: userId })).toString("base64url");
  return `${header}.${payload}.sig`;
}

function makeRequest(options: {
  hasFeature: boolean;
  body: Record<string, unknown>;
}): FastifyRequest {
  return {
    headers: { authorization: `Bearer ${fakeToken("pastor-1")}` },
    churchContext: {
      activeChurchId: "church-1",
      role: "PASTOR",
      canManageMembers: true,
      roles: [],
      membershipId: "membership-1",
      hasFeature: () => options.hasFeature,
    },
    params: {},
    body: options.body,
  } as unknown as FastifyRequest;
}

describe("UserAdapters.updateOwnChurch plan gate", () => {
  let adapters: UserAdapters;

  beforeEach(() => {
    jest.clearAllMocks();
    adapters = new UserAdapters();
    mockPrismaClient.user.findUnique.mockResolvedValue({
      id: "pastor-1",
      crunchId: "church-1",
      crunch: { id: "church-1" },
    });
  });

  it("blocks accentColor change on a FREE church", async () => {
    const request = makeRequest({ hasFeature: false, body: { accentColor: "#FF0000" } });

    await expect(adapters.updateOwnChurch(request)).rejects.toThrow(DomainError);
    expect(mockPrismaClient.crunch.update).not.toHaveBeenCalled();
  });

  it("blocks fontFamily change on a FREE church", async () => {
    const request = makeRequest({ hasFeature: false, body: { fontFamily: "MODERNA" } });

    await expect(adapters.updateOwnChurch(request)).rejects.toThrow(DomainError);
  });

  it("allows basic fields (name) on a FREE church", async () => {
    mockPrismaClient.crunch.update.mockResolvedValue({ id: "church-1", name: "Nova Igreja" });
    const request = makeRequest({ hasFeature: false, body: { name: "Nova Igreja" } });

    await adapters.updateOwnChurch(request);

    expect(mockPrismaClient.crunch.update).toHaveBeenCalled();
  });

  it("allows appearance fields on a PRO church", async () => {
    mockPrismaClient.crunch.update.mockResolvedValue({ id: "church-1", accentColor: "#FF0000" });
    const request = makeRequest({ hasFeature: true, body: { accentColor: "#FF0000" } });

    await adapters.updateOwnChurch(request);

    expect(mockPrismaClient.crunch.update).toHaveBeenCalled();
  });
});

describe("UserAdapters landing da igreja", () => {
  let adapters: UserAdapters;

  beforeEach(() => {
    jest.clearAllMocks();
    adapters = new UserAdapters();
    mockPrismaClient.user.findUnique.mockResolvedValue({
      id: "pastor-1",
      crunchId: "church-1",
      crunch: { id: "church-1" },
    });
  });

  it("blocks landingConfig change on a FREE church", async () => {
    const request = makeRequest({ hasFeature: false, body: { landingConfig: { hero: { layout: "SPLIT" } } } });

    await expect(adapters.updateOwnChurch(request)).rejects.toThrow(DomainError);
    expect(mockPrismaClient.crunch.update).not.toHaveBeenCalled();
  });

  it("saves a normalized landingConfig on a PRO church", async () => {
    mockPrismaClient.crunch.update.mockResolvedValue({ id: "church-1" });
    const request = makeRequest({
      hasFeature: true,
      body: { landingConfig: { hero: { layout: "SPLIT", title: "a".repeat(100) } } },
    });

    await adapters.updateOwnChurch(request);

    const call = mockPrismaClient.crunch.update.mock.calls[0][0];
    expect(call.data.landingConfig.hero).toEqual({ layout: "SPLIT", title: "a".repeat(80) });
    expect(call.data.landingConfig.sections).toHaveLength(7);
    expect(call.select.landingConfig).toBe(true);
  });

  it("rejects a landingConfig that is not an object", async () => {
    const request = makeRequest({ hasFeature: true, body: { landingConfig: "x" } });

    await expect(adapters.updateOwnChurch(request)).rejects.toThrow(DomainError);
  });

  function uploadRequest(hasFeature: boolean, mimetype = "image/png") {
    const request = makeRequest({ hasFeature, body: {} }) as FastifyRequest & { file: unknown };
    request.headers.host = "api.test";
    request.file = jest.fn().mockResolvedValue({
      filename: "capa.png",
      mimetype,
      toBuffer: async () => Buffer.from("img"),
    });
    return request;
  }

  it("stores the landing image in the landing folder without touching the logo", async () => {
    const result = await adapters.uploadLandingImage(uploadRequest(true));

    expect(result.key).toMatch(/^church\/church-1\/landing\/[0-9a-f-]+\.png$/);
    expect(result.url).toContain("/uploads/church/church-1/landing/");
    expect(mockWriteFile).toHaveBeenCalled();
    expect(mockPrismaClient.crunch.update).not.toHaveBeenCalled();
  });

  it("blocks the landing image on a FREE church", async () => {
    await expect(adapters.uploadLandingImage(uploadRequest(false))).rejects.toThrow(DomainError);
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  it("rejects a landing image that is not PNG, JPG or WEBP", async () => {
    await expect(adapters.uploadLandingImage(uploadRequest(true, "image/gif"))).rejects.toThrow(DomainError);
  });
});

describe("UserAdapters.createPastor validation", () => {
  let adapters: UserAdapters;

  beforeEach(() => {
    jest.clearAllMocks();
    adapters = new UserAdapters();
    mockPrismaClient.user.findUnique.mockResolvedValue(null);
    mockKeycloakCreateUser.mockResolvedValue("keycloak-user-1");
    mockKeycloakDeleteUser.mockResolvedValue(undefined);
  });

  it("rejects an invalid email before contacting Keycloak", async () => {
    await expect(
      adapters.createPastor({
        body: {
          name: "Teste",
          email: "teste",
          phone: "teste",
          password: "teste123",
        },
      } as FastifyRequest),
    ).rejects.toThrow("Email inválido");

    expect(mockKeycloakCreateUser).not.toHaveBeenCalled();
  });

  it("turns a Keycloak duplicate email into a user-facing domain error", async () => {
    mockKeycloakCreateUser.mockRejectedValue({
      response: {
        status: 409,
        data: { errorMessage: "User exists with same username" },
      },
    });

    await expect(
      adapters.createPastor({
        body: {
          name: "Teste",
          email: "teste@example.com",
          phone: "teste",
          password: "teste123",
        },
      } as FastifyRequest),
    ).rejects.toMatchObject({
      name: "DomainError",
      message: "Já existe uma conta com esse email",
    });
  });
});

function makeCrunch(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "church-1",
    name: "Igreja Central",
    slug: "igreja-central",
    city: "Maringá",
    road: "Rua A",
    number: null,
    localZipCode: "87000-000",
    state: "PR",
    complement: null,
    document: null,
    logo: null,
    accentColor: null,
    textColor: null,
    fontFamily: null,
    isActive: true,
    userMainId: "pastor-1",
    phone: null,
    whatsapp: null,
    email: null,
    instagram: null,
    facebook: null,
    youtube: null,
    website: null,
    plan: "FREE",
    subscriptionStatus: "TRIALING",
    trialEndsAt: null,
    ...overrides,
  };
}

function makeMeRequest(): FastifyRequest {
  return {
    headers: { authorization: `Bearer ${fakeToken("pastor-1")}` },
    churchContext: {
      activeChurchId: "church-1",
      role: "PASTOR",
      canManageMembers: true,
      roles: [],
      membershipId: "membership-1",
      hasFeature: () => false,
    },
    params: {},
    body: {},
  } as unknown as FastifyRequest;
}

describe("UserAdapters.getMe exposes plan features", () => {
  let adapters: UserAdapters;

  beforeEach(() => {
    jest.clearAllMocks();
    adapters = new UserAdapters();
  });

  it("returns an empty features list for a FREE church", async () => {
    mockPrismaClient.user.findUnique.mockResolvedValue({
      id: "pastor-1",
      name: "Pastor Teste",
      email: "pastor@teste.com",
      phone: null,
      mustChangePassword: false,
      isDemoUser: false,
      crunch: makeCrunch({ plan: "FREE" }),
      churchMemberships: [],
    });

    const result = await adapters.getMe(makeMeRequest());

    expect(result.church?.plan).toBe("FREE");
    expect(result.church?.features).toEqual([]);
  });

  it("returns the full Pro feature list for an active PRO church", async () => {
    mockPrismaClient.user.findUnique.mockResolvedValue({
      id: "pastor-1",
      name: "Pastor Teste",
      email: "pastor@teste.com",
      phone: null,
      mustChangePassword: false,
      isDemoUser: false,
      crunch: makeCrunch({ plan: "PRO", subscriptionStatus: "ACTIVE" }),
      churchMemberships: [],
    });

    const result = await adapters.getMe(makeMeRequest());

    expect(result.church?.plan).toBe("PRO");
    expect(result.church?.features).toContain("REPORTS");
    expect(result.church?.features).toContain("CUSTOM_ROLES");
  });
});

function makeUploadRequest(
  file: { filename: string; mimetype: string; toBuffer: () => Promise<Buffer> } | undefined,
): FastifyRequest {
  return {
    headers: { authorization: `Bearer ${fakeToken("pastor-1")}`, host: "localhost:8000" },
    file: async () => file,
  } as unknown as FastifyRequest;
}

describe("UserAdapters.uploadMyAvatar", () => {
  let adapters: UserAdapters;

  beforeEach(() => {
    jest.clearAllMocks();
    adapters = new UserAdapters();
    mockPrismaClient.user.update.mockResolvedValue({ id: "pastor-1" });
  });

  it("rejects when no file is sent", async () => {
    await expect(adapters.uploadMyAvatar(makeUploadRequest(undefined))).rejects.toThrow(
      DomainError,
    );
  });

  it("rejects an invalid mimetype", async () => {
    await expect(
      adapters.uploadMyAvatar(
        makeUploadRequest({
          filename: "malware.exe",
          mimetype: "application/octet-stream",
          toBuffer: async () => Buffer.from("x"),
        }),
      ),
    ).rejects.toThrow(DomainError);
  });

  it("rejects a file over 5MB", async () => {
    const bigBuffer = Buffer.alloc(6 * 1024 * 1024);

    await expect(
      adapters.uploadMyAvatar(
        makeUploadRequest({
          filename: "big.png",
          mimetype: "image/png",
          toBuffer: async () => bigBuffer,
        }),
      ),
    ).rejects.toThrow(DomainError);
  });

  it("saves the file, updates avatarUrl and returns the upload metadata", async () => {
    const buffer = Buffer.from("conteudo da imagem");

    const result = await adapters.uploadMyAvatar(
      makeUploadRequest({
        filename: "eu.png",
        mimetype: "image/png",
        toBuffer: async () => buffer,
      }),
    );

    expect(mockMkdir).toHaveBeenCalled();
    expect(mockWriteFile).toHaveBeenCalled();
    expect(mockPrismaClient.user.update).toHaveBeenCalledWith({
      where: { id: "pastor-1" },
      data: { avatarUrl: expect.stringContaining("/uploads/user/pastor-1/avatar/") },
    });
    expect(result.url).toContain("/uploads/user/pastor-1/avatar/");
    expect(result.mimeType).toBe("image/png");
    expect(result.size).toBe(buffer.byteLength);
  });
});

describe("formatChurch landing", () => {
  const base = {
    id: "church-1",
    name: "Igreja",
    slug: "igreja",
    city: "",
    road: "",
    number: null,
    localZipCode: "",
    state: "",
    complement: null,
    document: null,
    logo: null,
    accentColor: null,
    isActive: true,
    userMainId: null,
    plan: "PRO",
    subscriptionStatus: "ACTIVE",
    trialEndsAt: null,
    pastDueSince: null,
  };

  it("sends the saved landing config, normalized, to the settings screen", () => {
    const church = formatChurch({ ...base, landingConfig: { hero: { layout: "SPLIT" } } });
    expect(church.landingConfig.hero.layout).toBe("SPLIT");
    expect(church.landingConfig.sections).toHaveLength(7);
  });

  it("sends the default config when nothing was saved", () => {
    expect(formatChurch(base).landingConfig.hero.layout).toBe("TEXT");
  });
});
