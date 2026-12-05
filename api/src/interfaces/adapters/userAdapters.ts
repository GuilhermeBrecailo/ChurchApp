import { UpdateUserService } from "../../application/Services/User/UpdateUserService";
import { CreateUserUseCase } from "../../application/use-cases/User/CreateUserUseCase";
import { DeleteUserUseCase } from "../../application/use-cases/User/DeleteUserUseCase";
import { GetAllUserUseCase } from "../../application/use-cases/User/GetAllUserUseCase";
import { GetUserByIdUseCase } from "../../application/use-cases/User/GetUserByIdUseCase";
import { UpdateUserUseCase } from "../../application/use-cases/User/UpdateUserUseCase";
import { UserRepository } from "../../infrastructure/repositories/UserRepository";
import { FastifyRequest } from "fastify/types/request";
import crypto from "node:crypto";
import { User, UserDTO } from "../../domain/entities/User";
import { KeycloakProvider } from "../../infrastructure/identity/KeycloakProvider";
import { $prismaClient } from "../../../config/database";
import { DomainError } from "../../domain/value-objects/utils/DomainError";
import { normalizeLandingConfig, parseLandingConfigInput } from "../../domain/landingConfig";
import { resolveActiveChurchContext } from "../utils/churchContext";
import { assertChurchSlugAvailable, ensureUniqueChurchSlug } from "../utils/churchSlug";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { isValidFontKey } from "../../domain/appearance";
import { hasPermission } from "../../application/Services/Auth/AuthorizationService";
import { PermissionKey } from "../../domain/permissions";
import { PLAN_FEATURES, resolveEffectivePlan, pastDueGraceDaysLeft } from "../../domain/planConfig";
import { CommercialLeadRepository } from "./commercialLeadRepository";
import { pushNotificationService } from "../../infrastructure/notifications/PushNotificationService";
import { z } from "zod";
import { ensureRosterMemberForUser } from "../utils/rosterLink";
import { generateTemporaryPassword } from "../utils/temporaryPassword";

const TRIAL_PERIOD_DAYS = 90;

const userRepository = new UserRepository();
const createUserUseCase = new CreateUserUseCase(userRepository);
const deleteUserUseCase = new DeleteUserUseCase(userRepository);
const getUserByIdUseCase = new GetUserByIdUseCase(userRepository);
const getAllUserUseCase = new GetAllUserUseCase(userRepository);
const updateUserUseCase = new UpdateUserUseCase(userRepository);
const commercialLeadRepository = new CommercialLeadRepository();

const updateUserService = new UpdateUserService(
  getUserByIdUseCase,
  updateUserUseCase,
);

const CHURCH_PHOTO_MAX_SIZE_BYTES = 5 * 1024 * 1024;
const CHURCH_PHOTO_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"];
const USER_AVATAR_MAX_SIZE_BYTES = CHURCH_PHOTO_MAX_SIZE_BYTES;
const USER_AVATAR_MIME_TYPES = CHURCH_PHOTO_MIME_TYPES;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getStringField(value: unknown, field: string) {
  if (!isRecord(value) || typeof value[field] !== "string") {
    return undefined;
  }

  return value[field];
}

function mapPastorSignupError(error: unknown): DomainError {
  if (error instanceof DomainError) {
    return error;
  }

  const response = isRecord(error) && isRecord(error.response)
    ? error.response
    : undefined;
  const status = typeof response?.status === "number" ? response.status : undefined;
  const responseData = response?.data;
  const details = [
    getStringField(error, "message"),
    getStringField(responseData, "errorMessage"),
    getStringField(responseData, "error"),
    typeof responseData === "string" ? responseData : undefined,
  ]
    .filter((value): value is string => Boolean(value))
    .join(" ");

  if (
    status === 409 ||
    /already exists|exists with same|duplicate|already registered|já existe/i.test(
      details,
    )
  ) {
    return new DomainError("Já existe uma conta com esse email");
  }

  return new DomainError(
    "Não foi possível concluir o cadastro agora. Tente novamente.",
  );
}

const INITIAL_CHURCH_MINISTRY_TYPES = new Set([
  "WORSHIP",
  "DEACONATE",
  "KIDS",
  "RECEPTION",
  "MEDIA",
  "INTERCESSION",
  "OTHER",
]);

const INITIAL_CHURCH_MINISTRY_MODULES: Record<string, string[]> = {
  WORSHIP: ["SCHEDULES", "TASKS", "RESOURCES", "SONGS"],
  DEACONATE: ["SCHEDULES", "TASKS", "RESOURCES"],
  KIDS: ["SCHEDULES", "TASKS", "RESOURCES", "CLASSES"],
  RECEPTION: ["SCHEDULES", "TASKS", "RESOURCES"],
  MEDIA: ["SCHEDULES", "TASKS", "RESOURCES"],
  INTERCESSION: ["SCHEDULES", "TASKS", "RESOURCES"],
  OTHER: ["SCHEDULES", "TASKS", "RESOURCES"],
};

export function formatChurch(church: {
  id: string;
  name: string;
  slug: string;
  city: string;
  road: string;
  number: string | null;
  localZipCode: string;
  state: string;
  complement: string | null;
  document: string | null;
  logo: string | null;
  accentColor: string | null;
  textColor?: string | null;
  fontFamily?: string | null;
  isActive: boolean;
  userMainId: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  instagram?: string | null;
  facebook?: string | null;
  youtube?: string | null;
  website?: string | null;
  landingConfig?: unknown;
  plan: string;
  subscriptionStatus: string;
  trialEndsAt: Date | null;
  pastDueSince: Date | null;
}) {
  const effectivePlan = resolveEffectivePlan(church);

  return {
    id: church.id,
    name: church.name,
    slug: church.slug,
    city: church.city,
    road: church.road,
    number: church.number,
    localZipCode: church.localZipCode,
    state: church.state,
    complement: church.complement,
    document: church.document,
    logo: church.logo,
    accentColor: church.accentColor,
    textColor: church.textColor ?? null,
    fontFamily: church.fontFamily ?? null,
    isActive: church.isActive,
    userMainId: church.userMainId,
    phone: church.phone ?? null,
    whatsapp: church.whatsapp ?? null,
    email: church.email ?? null,
    instagram: church.instagram ?? null,
    facebook: church.facebook ?? null,
    youtube: church.youtube ?? null,
    website: church.website ?? null,
    landingConfig: normalizeLandingConfig(church.landingConfig),
    plan: church.plan,
    subscriptionStatus: church.subscriptionStatus,
    trialEndsAt: church.trialEndsAt,
    pastDueGraceDaysLeft: pastDueGraceDaysLeft(church),
    effectivePlan,
    features: PLAN_FEATURES[effectivePlan],
  };
}

function getAuthUserId(request: FastifyRequest) {
  const authHeader = request.headers.authorization;
  const token = authHeader?.replace("Bearer ", "");

  if (!token) {
    throw new DomainError("Token não fornecido");
  }

  const [, payload] = token.split(".");

  if (!payload) {
    throw new DomainError("Token inválido");
  }

  const decoded = JSON.parse(Buffer.from(payload, "base64url").toString());

  if (!decoded?.sub) {
    throw new DomainError("Token sem usuário");
  }

  return decoded.sub as string;
}

export class UserAdapters {
  async createPastor(request: FastifyRequest) {
    const { email, name, phone, password, commercialLeadToken } = request.body as {
      email?: string;
      name?: string;
      phone?: string;
      password?: string;
      commercialLeadToken?: string;
    };

    if (!name?.trim()) {
      throw new DomainError("Nome é obrigatório");
    }

    if (!email?.trim()) {
      throw new DomainError("Email é obrigatório");
    }

    if (!phone?.trim()) {
      throw new DomainError("Telefone é obrigatório");
    }

    if (!password || password.length < 6) {
      throw new DomainError("Senha deve ter pelo menos 6 caracteres");
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedName = name.trim();
    const normalizedPhone = phone.trim();

    const emailValidation = z.string().email("Email inválido").safeParse(normalizedEmail);
    if (!emailValidation.success) {
      throw new DomainError("Email inválido");
    }

    const existingUser = await $prismaClient.user.findUnique({
      where: {
        email: normalizedEmail,
      },
    });

    if (existingUser) {
      throw new DomainError("Já existe um usuário com esse email");
    }

    const identityProvider = new KeycloakProvider();
    let keycloakId: string | undefined;

    try {
      keycloakId = await identityProvider.createUser(
        normalizedEmail,
        normalizedName,
        password,
      );

      const userEntity = User.create({
        id: keycloakId,
        name: normalizedName,
        email: normalizedEmail,
        phone: normalizedPhone,
        role: "PASTOR",
      });

      const createdUser = await createUserUseCase.execute(userEntity);

      if (commercialLeadToken?.trim()) {
        await commercialLeadRepository
          .markStageBySignupToken(
            commercialLeadToken.trim(),
            "SIGNED_UP",
          )
          .catch(() => undefined);
      }

      return createdUser;
    } catch (error) {
      if (keycloakId) {
        await identityProvider.deleteUser(keycloakId).catch(() => undefined);
      }

      throw mapPastorSignupError(error);
    }
  }

  async getMe(request: FastifyRequest) {
    const userId = getAuthUserId(request);

    const user = await $prismaClient.user.findUnique({
      where: {
        id: userId,
      },
      include: {
        crunch: true,
        churchMemberships: {
          where: { isActive: true },
          orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
          include: {
            crunch: true,
            membershipRoles: {
              include: {
                churchRole: {
                  select: {
                    id: true,
                    name: true,
                    scope: true,
                    departmentId: true,
                    permissions: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new DomainError("Usuário não encontrado");
    }

    const context =
      request.churchContext ?? (await resolveActiveChurchContext(request, user.id));
    const activeMembership =
      user.churchMemberships.find(
        (membership) => membership.crunchId === context.activeChurchId,
      ) ?? user.churchMemberships[0] ?? null;
    const activeChurch = activeMembership?.crunch ?? user.crunch ?? null;
    const memberships = user.churchMemberships.map((membership) => ({
      id: membership.id,
      role: membership.role,
      canManageMembers: membership.canManageMembers,
      isPrimary: membership.isPrimary,
      isActive: membership.isActive,
      roles: membership.membershipRoles.map((mr) => ({
        id: mr.churchRole.id,
        name: mr.churchRole.name,
        scope: mr.churchRole.scope,
        departmentId: mr.churchRole.departmentId,
        permissions: mr.churchRole.permissions,
      })),
      church: formatChurch(membership.crunch),
    }));
    const church = activeChurch ? formatChurch(activeChurch) : null;
    // Uniao chata das permissoes ativas - atalho para checagens de igreja no
    // front. A checagem por ministerio usa `roles` (que carrega o departmentId).
    const permissions = [
      ...new Set(context.roles.flatMap((role) => role.permissions)),
    ];

    // Memberships isActive:false do proprio usuario - auto-cadastro pelo
    // link de convite aguardando aprovacao do pastor (churchInviteAdapters
    // .ts#registerByCode). Consulta separada da lista de `memberships` acima
    // (que fica so com as ativas) pra nao mudar `hasChurch`/`memberships` e
    // acabar destravando acesso indevido antes da aprovacao.
    const pendingMemberships = await $prismaClient.churchMembership.findMany({
      where: { userId: user.id, isActive: false },
      select: { crunch: { select: { id: true, name: true, slug: true } } },
    });
    // slug: a tela "Aguardando aprovacao" oferece "Ver a pagina da igreja"
    // (/c/:slug) enquanto o pedido nao e aprovado.
    const pendingChurches = pendingMemberships.map((membership) => ({
      id: membership.crunch.id,
      name: membership.crunch.name,
      slug: membership.crunch.slug,
    }));

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      role: context.role,
      crunchId: context.activeChurchId,
      activeChurchId: context.activeChurchId,
      canManageMembers: context.canManageMembers,
      mustChangePassword: user.mustChangePassword,
      church,
      activeChurch: church,
      memberships,
      hasChurch: Boolean(context.activeChurchId || memberships.length),
      isTitularPastor: context.role === "PASTOR" && church?.userMainId === user.id,
      roles: context.roles,
      permissions,
      isDemoUser: user.isDemoUser,
      pendingChurches,
      navPreviewRole: user.navPreviewRole,
    };
  }

  async updateNavPreviewRole(request: FastifyRequest) {
    const userId = getAuthUserId(request);
    const body = request.body as { navPreviewRole?: string | null };
    const allowed = ["MEMBRO", "LIDER", "PASTOR"];

    if (body.navPreviewRole !== null && body.navPreviewRole !== undefined && !allowed.includes(body.navPreviewRole)) {
      throw new DomainError("Papel de pré-visualização inválido");
    }

    const context = request.churchContext ?? (await resolveActiveChurchContext(request, userId));
    const isPrivileged =
      context.role === "PASTOR" || context.role === "ADMIN" || context.role === "SUPER_ADMIN";

    if (!isPrivileged) {
      throw new DomainError("Apenas pastor ou admin pode usar a pré-visualização de navegação");
    }

    const navPreviewRole = body.navPreviewRole ?? null;

    await $prismaClient.user.update({
      where: { id: userId },
      data: { navPreviewRole },
    });

    return { navPreviewRole };
  }

  async getMyProfile(request: FastifyRequest) {
    const userId = getAuthUserId(request);

    const user = await $prismaClient.user.findUnique({
      where: {
        id: userId,
      },
      include: {
        departmentMemberships: {
          where: {
            isPrimary: true,
          },
          include: {
            department: {
              select: {
                id: true,
                name: true,
                type: true,
              },
            },
          },
          take: 1,
        },
        unavailableDates: {
          orderBy: {
            date: "asc",
          },
        },
      },
    });

    if (!user) {
      throw new DomainError("Usuário não encontrado");
    }

    const primaryMembership = user.departmentMemberships[0] || null;

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      role: user.role,
      profileSuggestion: user.profileSuggestion,
      mustChangePassword: user.mustChangePassword,
      primaryDepartmentId: primaryMembership?.departmentId || null,
      ministryFunction: primaryMembership?.function || "",
      primaryDepartment: primaryMembership?.department || null,
      unavailableDates: user.unavailableDates.map((item) =>
        item.date.toISOString().slice(0, 10),
      ),
    };
  }

  async updateMyProfile(request: FastifyRequest) {
    const userId = getAuthUserId(request);
    const body = request.body as {
      phone?: string;
      profileSuggestion?: string;
      primaryDepartmentId?: string | null;
      ministryFunction?: string;
      unavailableDates?: string[];
    };

    const user = await $prismaClient.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user) {
      throw new DomainError("Usuário não encontrado");
    }

    if (!user.crunchId) {
      throw new DomainError("Usuário não possui igreja vinculada");
    }

    if (body.primaryDepartmentId) {
      const department = await $prismaClient.department.findFirst({
        where: {
          id: body.primaryDepartmentId,
          crunchId: user.crunchId,
        },
      });

      if (!department) {
        throw new DomainError("Ministério não encontrado nesta igreja");
      }
    }

    const unavailableDates = Array.isArray(body.unavailableDates)
      ? [...new Set(body.unavailableDates)]
      : [];

    const normalizedUnavailableDates = unavailableDates.map((date) => {
      const parsedDate = new Date(`${date}T00:00:00.000`);

      if (Number.isNaN(parsedDate.getTime())) {
        throw new DomainError("Data de indisponibilidade inválida");
      }

      return parsedDate;
    });

    await $prismaClient.$transaction(async (tx) => {
      await tx.user.update({
        where: {
          id: user.id,
        },
        data: {
          phone: body.phone?.trim() || null,
          profileSuggestion: body.profileSuggestion?.trim() || null,
        },
      });

      await tx.userDepartmentMembership.deleteMany({
        where: {
          userId: user.id,
          isPrimary: true,
        },
      });

      if (body.primaryDepartmentId) {
        await tx.userDepartmentMembership.create({
          data: {
            id: crypto.randomUUID(),
            userId: user.id,
            departmentId: body.primaryDepartmentId,
            function: body.ministryFunction?.trim() || null,
            isPrimary: true,
          },
        });
      }

      await tx.userUnavailableDate.deleteMany({
        where: {
          userId: user.id,
        },
      });

      if (normalizedUnavailableDates.length > 0) {
        await tx.userUnavailableDate.createMany({
          data: normalizedUnavailableDates.map((date) => ({
            id: crypto.randomUUID(),
            userId: user.id,
            date,
          })),
        });
      }
    });

    return await this.getMyProfile(request);
  }

  async updateMyPassword(request: FastifyRequest) {
    const userId = getAuthUserId(request);
    const body = request.body as {
      password?: string;
      passwordConfirmation?: string;
    };

    if (!body.password || body.password.length < 6) {
      throw new DomainError("A nova senha deve ter pelo menos 6 caracteres");
    }

    if (
      body.passwordConfirmation !== undefined &&
      body.passwordConfirmation !== body.password
    ) {
      throw new DomainError("A confirmação da senha não confere");
    }

    const user = await $prismaClient.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        isDemoUser: true,
      },
    });

    if (!user) {
      throw new DomainError("Usuário não encontrado");
    }

    if (user.isDemoUser) {
      throw new DomainError("Não é possível alterar a senha do usuário demo");
    }

    const identityProvider = new KeycloakProvider();
    await identityProvider.updatePassword(user.id, body.password);

    await $prismaClient.user.update({
      where: {
        id: user.id,
      },
      data: {
        mustChangePassword: false,
      },
    });

    return { success: true };
  }

  async createOwnChurch(request: FastifyRequest) {
    const userId = getAuthUserId(request);
    const body = request.body as {
      name?: string;
      city?: string;
      road?: string;
      number?: string;
      localZipCode?: string;
      state?: string;
      complement?: string;
      document?: string;
      logo?: string;
      slug?: string;
      accentColor?: string | null;
      commercialLeadToken?: string;
      setupMode?: unknown;
      initialDepartments?: unknown;
    };

    if (!body.name?.trim()) {
      throw new DomainError("Nome da igreja é obrigatório");
    }

    const user = await $prismaClient.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user) {
      throw new DomainError("Usuário não encontrado");
    }

    if (user.role !== "PASTOR") {
      throw new DomainError("Apenas pastor pode criar uma igreja");
    }

    if (body.setupMode !== undefined && body.setupMode !== "now" && body.setupMode !== "later") {
      throw new DomainError("Opção de configuração inicial inválida");
    }

    if (body.initialDepartments !== undefined && !Array.isArray(body.initialDepartments)) {
      throw new DomainError("Lista de ministérios inválida");
    }

    const setupMode =
      body.setupMode ??
      (Array.isArray(body.initialDepartments) && body.initialDepartments.length > 0
        ? "now"
        : "later");
    const initialDepartmentInputs =
      setupMode === "now" && Array.isArray(body.initialDepartments)
        ? body.initialDepartments
        : [];

    if (initialDepartmentInputs.length > 12) {
      throw new DomainError("Você pode configurar até 12 ministérios neste passo");
    }

    if (setupMode === "now" && initialDepartmentInputs.length === 0) {
      throw new DomainError("Selecione ao menos um ministério ou escolha configurar depois");
    }

    const initialDepartments = initialDepartmentInputs.map((input) => {
      if (typeof input !== "object" || input === null || Array.isArray(input)) {
        throw new DomainError("Dados de ministério inválidos");
      }

      const department = input as { name?: unknown; type?: unknown };
      const name = typeof department.name === "string" ? department.name.trim() : "";
      const type = typeof department.type === "string" ? department.type.trim() : "";

      if (name.length < 2 || name.length > 80) {
        throw new DomainError("O nome do ministério deve ter entre 2 e 80 caracteres");
      }

      if (!INITIAL_CHURCH_MINISTRY_TYPES.has(type)) {
        throw new DomainError("Tipo de ministério inválido");
      }

      return { name, type };
    });

    const normalizedMinistryNames = initialDepartments.map(({ name }) =>
      name.toLocaleLowerCase("pt-BR"),
    );
    if (new Set(normalizedMinistryNames).size !== normalizedMinistryNames.length) {
      throw new DomainError("Remova os ministérios com nomes repetidos");
    }

    const slug = await ensureUniqueChurchSlug(body.slug?.trim() || body.name.trim());

    const church = await $prismaClient.$transaction(async (tx) => {
      const createdChurch = await tx.crunch.create({
        data: {
          name: body.name!.trim(),
          slug,
          userMainId: user.id,
          logo: body.logo ?? "",
          accentColor: body.accentColor?.trim() || null,
          city: body.city ?? "",
          road: body.road ?? "",
          localZipCode: body.localZipCode ?? "",
          state: body.state ?? "",
          number: body.number ?? "",
          complement: body.complement ?? "",
          document: body.document ?? "",
          isActive: true,
          plan: "PRO",
          subscriptionStatus: "TRIALING",
          trialEndsAt: new Date(Date.now() + TRIAL_PERIOD_DAYS * 24 * 60 * 60 * 1000),
        },
      });

      await tx.user.update({
        where: {
          id: user.id,
        },
        data: {
          ...(user.crunchId ? {} : { crunchId: createdChurch.id }),
        },
      });

      await tx.churchMembership.upsert({
        where: {
          userId_crunchId: {
            userId: user.id,
            crunchId: createdChurch.id,
          },
        },
        update: {
          role: "PASTOR",
          canManageMembers: true,
          isActive: true,
        },
        create: {
          userId: user.id,
          crunchId: createdChurch.id,
          role: "PASTOR",
          canManageMembers: true,
          isPrimary: !user.crunchId,
        },
      });

      if (initialDepartments.length > 0) {
        let canSetPrimaryDepartment =
          !(await tx.userDepartmentMembership.findFirst({
            where: { userId: user.id, isPrimary: true },
            select: { id: true },
          }));

        for (const departmentDraft of initialDepartments) {
          const department = await tx.department.create({
            data: {
              id: crypto.randomUUID(),
              name: departmentDraft.name,
              type: departmentDraft.type,
              modules: INITIAL_CHURCH_MINISTRY_MODULES[departmentDraft.type],
              leaderId: user.id,
              crunchId: createdChurch.id,
              isActive: true,
            },
            select: { id: true },
          });

          await tx.userDepartmentMembership.create({
            data: {
              id: crypto.randomUUID(),
              userId: user.id,
              departmentId: department.id,
              isPrimary: canSetPrimaryDepartment,
            },
          });
          canSetPrimaryDepartment = false;
        }
      }

      return createdChurch;
    });

    if (body.commercialLeadToken?.trim()) {
      await commercialLeadRepository
        .markStageBySignupToken(body.commercialLeadToken.trim(), "ACTIVATED")
        .catch(() => undefined);
    }

    return {
      id: church.id,
      name: church.name,
      userMainId: church.userMainId,
      slug: church.slug,
      accentColor: church.accentColor,
    };
  }

  // Foto/logo da igreja. Mesmo contrato do upload de PDF dos ministerios: o
  // binario vai pro disco em uploads/ e o banco guarda so a URL.
  async uploadChurchPhoto(request: FastifyRequest) {
    const { churchId, image } = await this.saveChurchImage(request, "photos");

    await $prismaClient.crunch.update({
      where: { id: churchId },
      data: { logo: image.url },
    });

    return image;
  }

  // Imagem da landing (capa, Sobre nos). So grava o arquivo: quem usa a URL e
  // o landingConfig, salvo depois pelo PATCH /api/church.
  async uploadLandingImage(request: FastifyRequest) {
    const { image } = await this.saveChurchImage(request, "landing", {
      requireFeature: "CUSTOM_PUBLIC_PAGE",
    });
    return image;
  }

  private async saveChurchImage(
    request: FastifyRequest,
    folder: "photos" | "landing",
    options: { requireFeature?: "CUSTOM_PUBLIC_PAGE" } = {},
  ) {
    const userId = getAuthUserId(request);
    const context =
      request.churchContext ?? (await resolveActiveChurchContext(request, userId));

    if (!context.activeChurchId) {
      throw new DomainError("Usuario nao possui igreja vinculada");
    }

    if (
      context.role !== "PASTOR" &&
      context.role !== "ADMIN" &&
      context.role !== "SUPER_ADMIN"
    ) {
      throw new DomainError("Apenas pastores ou admins podem alterar a foto da igreja");
    }

    if (options.requireFeature && !context.hasFeature(options.requireFeature)) {
      throw new DomainError(
        "Personalização da página pública está disponível apenas no plano Pro",
      );
    }

    const multipartRequest = request as FastifyRequest & {
      file: (options?: unknown) => Promise<{
        filename: string;
        mimetype: string;
        toBuffer: () => Promise<Buffer>;
      } | undefined>;
    };
    const file = await multipartRequest.file({
      limits: {
        fileSize: CHURCH_PHOTO_MAX_SIZE_BYTES,
        files: 1,
      },
    });

    if (!file) {
      throw new DomainError("Imagem nao enviada");
    }

    if (!CHURCH_PHOTO_MIME_TYPES.includes(file.mimetype)) {
      throw new DomainError("Envie uma imagem PNG, JPG ou WEBP");
    }

    const buffer = await file.toBuffer();

    if (buffer.byteLength > CHURCH_PHOTO_MAX_SIZE_BYTES) {
      throw new DomainError("A imagem deve ter no maximo 5 MB");
    }

    const extension =
      {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp",
      }[file.mimetype] || "png";
    const key = path.posix.join(
      "church",
      context.activeChurchId,
      folder,
      `${crypto.randomUUID()}.${extension}`,
    );
    const targetPath = path.join(process.cwd(), "uploads", key);

    await mkdir(path.dirname(targetPath), { recursive: true });
    await writeFile(targetPath, buffer);

    const host = request.headers.host || `localhost:${process.env.API_PORT || 8000}`;
    const baseUrl = process.env.URL_BACKEND || `http://${host}`;
    const url = `${baseUrl.replace(/\/$/, "")}/uploads/${key}`;

    return {
      churchId: context.activeChurchId,
      image: { url, key, mimeType: file.mimetype, size: buffer.byteLength },
    };
  }

  // Foto de perfil do proprio usuario. Mesmo contrato do upload de foto da
  // igreja: o binario vai pro disco em uploads/ e o banco guarda so a URL.
  // Diferente da foto da igreja, qualquer usuario autenticado pode trocar a
  // propria - nao ha checagem de papel aqui.
  async uploadMyAvatar(request: FastifyRequest) {
    const userId = getAuthUserId(request);

    const multipartRequest = request as FastifyRequest & {
      file: (options?: unknown) => Promise<{
        filename: string;
        mimetype: string;
        toBuffer: () => Promise<Buffer>;
      } | undefined>;
    };
    const file = await multipartRequest.file({
      limits: {
        fileSize: USER_AVATAR_MAX_SIZE_BYTES,
        files: 1,
      },
    });

    if (!file) {
      throw new DomainError("Imagem nao enviada");
    }

    if (!USER_AVATAR_MIME_TYPES.includes(file.mimetype)) {
      throw new DomainError("Envie uma imagem PNG, JPG ou WEBP");
    }

    const buffer = await file.toBuffer();

    if (buffer.byteLength > USER_AVATAR_MAX_SIZE_BYTES) {
      throw new DomainError("A imagem deve ter no maximo 5 MB");
    }

    const extension =
      {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp",
      }[file.mimetype] || "png";
    const key = path.posix.join(
      "user",
      userId,
      "avatar",
      `${crypto.randomUUID()}.${extension}`,
    );
    const targetPath = path.join(process.cwd(), "uploads", key);

    await mkdir(path.dirname(targetPath), { recursive: true });
    await writeFile(targetPath, buffer);

    const host = request.headers.host || `localhost:${process.env.API_PORT || 8000}`;
    const baseUrl = process.env.URL_BACKEND || `http://${host}`;
    const url = `${baseUrl.replace(/\/$/, "")}/uploads/${key}`;

    await $prismaClient.user.update({
      where: { id: userId },
      data: { avatarUrl: url },
    });

    return {
      url,
      key,
      mimeType: file.mimetype,
      size: buffer.byteLength,
    };
  }

  async updateOwnChurch(request: FastifyRequest) {
    const userId = getAuthUserId(request);
    const body = request.body as {
      name?: string;
      city?: string;
      road?: string;
      number?: string | null;
      localZipCode?: string;
      state?: string;
      complement?: string | null;
      document?: string | null;
      logo?: string | null;
      isActive?: boolean;
      slug?: string;
      accentColor?: string | null;
      textColor?: string | null;
      fontFamily?: string | null;
      phone?: string | null;
      whatsapp?: string | null;
      email?: string | null;
      instagram?: string | null;
      facebook?: string | null;
      youtube?: string | null;
      website?: string | null;
      landingConfig?: unknown;
    };

    // Rodape: contatos como texto; redes/site viram link (assume https:// se
    // vier sem esquema). So aplica os campos que o corpo enviou.
    const cleanText = (value?: string | null) =>
      typeof value === "string" && value.trim() ? value.trim() : null;
    const cleanLink = (value?: string | null) => {
      const trimmed = cleanText(value);
      if (!trimmed) return null;
      return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    };
    const footerData = {
      ...(body.phone !== undefined ? { phone: cleanText(body.phone) } : {}),
      ...(body.whatsapp !== undefined ? { whatsapp: cleanText(body.whatsapp) } : {}),
      ...(body.email !== undefined ? { email: cleanText(body.email) } : {}),
      ...(body.instagram !== undefined ? { instagram: cleanLink(body.instagram) } : {}),
      ...(body.facebook !== undefined ? { facebook: cleanLink(body.facebook) } : {}),
      ...(body.youtube !== undefined ? { youtube: cleanLink(body.youtube) } : {}),
      ...(body.website !== undefined ? { website: cleanLink(body.website) } : {}),
    };
    const footerSelect = {
      phone: true,
      whatsapp: true,
      email: true,
      instagram: true,
      facebook: true,
      youtube: true,
      website: true,
    } as const;

    // Aparencia: cor do texto livre (hex/nome CSS); fonte precisa bater com a
    // lista curada (ALLOWED_FONT_KEYS) - fora dela, o valor e ignorado.
    if (body.fontFamily !== undefined && body.fontFamily !== null && !isValidFontKey(body.fontFamily)) {
      throw new DomainError("Estilo de fonte invalido");
    }
    // Landing (capa, blocos, Sobre nos): validada e normalizada antes de salvar.
    const landingConfig =
      body.landingConfig !== undefined ? parseLandingConfigInput(body.landingConfig) : undefined;
    const appearanceData = {
      ...(body.textColor !== undefined ? { textColor: cleanText(body.textColor) } : {}),
      ...(body.fontFamily !== undefined ? { fontFamily: body.fontFamily || null } : {}),
      ...(landingConfig !== undefined ? { landingConfig } : {}),
    };
    const appearanceSelect = {
      textColor: true,
      fontFamily: true,
      landingConfig: true,
    } as const;

    const wantsAppearanceChange =
      body.logo !== undefined ||
      body.accentColor !== undefined ||
      body.textColor !== undefined ||
      body.fontFamily !== undefined ||
      body.landingConfig !== undefined;

    const user = await $prismaClient.user.findUnique({
      where: {
        id: userId,
      },
      include: {
        crunch: true,
      },
    });

    if (!user || !user.crunchId || !user.crunch) {
      const context =
        request.churchContext ?? (await resolveActiveChurchContext(request, userId));

      if (!context.activeChurchId) {
        throw new DomainError("Usuario nao possui igreja vinculada");
      }

      const canEditChurch =
        context.role === "PASTOR" ||
        context.role === "ADMIN" ||
        context.role === "SUPER_ADMIN";

      if (!canEditChurch) {
        throw new DomainError("Apenas pastores ou admins podem editar a igreja");
      }

      if (wantsAppearanceChange && !context.hasFeature("CUSTOM_PUBLIC_PAGE")) {
        throw new DomainError(
          "Personalização da página pública está disponível apenas no plano Pro",
        );
      }

      if (body.name !== undefined && !body.name.trim()) {
        throw new DomainError("Nome da igreja e obrigatorio");
      }

      const slug = body.slug !== undefined
        ? await assertChurchSlugAvailable(body.slug, context.activeChurchId)
        : undefined;

      return await $prismaClient.crunch.update({
        where: {
          id: context.activeChurchId,
        },
        data: {
          ...(body.name !== undefined ? { name: body.name.trim() } : {}),
          ...(slug !== undefined ? { slug } : {}),
          ...(body.city !== undefined ? { city: body.city.trim() } : {}),
          ...(body.road !== undefined ? { road: body.road.trim() } : {}),
          ...(body.number !== undefined ? { number: body.number?.trim() || null } : {}),
          ...(body.localZipCode !== undefined
            ? { localZipCode: body.localZipCode.trim() }
            : {}),
          ...(body.state !== undefined ? { state: body.state.trim() } : {}),
          ...(body.complement !== undefined
            ? { complement: body.complement?.trim() || null }
            : {}),
          ...(body.document !== undefined
            ? { document: body.document?.trim() || null }
            : {}),
          ...(body.logo !== undefined ? { logo: body.logo?.trim() || null } : {}),
          ...(body.accentColor !== undefined ? { accentColor: body.accentColor?.trim() || null } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
          ...footerData,
          ...appearanceData,
        },
        select: {
          id: true,
          name: true,
          slug: true,
          city: true,
          road: true,
          number: true,
          localZipCode: true,
          state: true,
          complement: true,
          document: true,
          logo: true,
          accentColor: true,
          isActive: true,
          userMainId: true,
          ...footerSelect,
          ...appearanceSelect,
        },
      });
    }

    const context =
      request.churchContext ?? (await resolveActiveChurchContext(request, userId));

    if (!context.activeChurchId) {
      throw new DomainError("Usuario nao possui igreja vinculada");
    }

    const canEditChurch =
      context.role === "PASTOR" ||
      context.role === "ADMIN" ||
      context.role === "SUPER_ADMIN";

    if (!canEditChurch) {
      throw new DomainError("Apenas pastores ou admins podem editar a igreja");
    }

    if (wantsAppearanceChange && !context.hasFeature("CUSTOM_PUBLIC_PAGE")) {
      throw new DomainError(
        "Personalização da página pública está disponível apenas no plano Pro",
      );
    }

    if (body.name !== undefined && !body.name.trim()) {
      throw new DomainError("Nome da igreja e obrigatorio");
    }

    const slug = body.slug !== undefined
      ? await assertChurchSlugAvailable(body.slug, context.activeChurchId)
      : undefined;

    const updatedChurch = await $prismaClient.crunch.update({
      where: {
        id: context.activeChurchId,
      },
      data: {
        ...(body.name !== undefined ? { name: body.name.trim() } : {}),
        ...(slug !== undefined ? { slug } : {}),
        ...(body.city !== undefined ? { city: body.city.trim() } : {}),
        ...(body.road !== undefined ? { road: body.road.trim() } : {}),
        ...(body.number !== undefined ? { number: body.number?.trim() || null } : {}),
        ...(body.localZipCode !== undefined
          ? { localZipCode: body.localZipCode.trim() }
          : {}),
        ...(body.state !== undefined ? { state: body.state.trim() } : {}),
        ...(body.complement !== undefined
          ? { complement: body.complement?.trim() || null }
          : {}),
        ...(body.document !== undefined
          ? { document: body.document?.trim() || null }
          : {}),
        ...(body.logo !== undefined ? { logo: body.logo?.trim() || null } : {}),
        ...(body.accentColor !== undefined ? { accentColor: body.accentColor?.trim() || null } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...footerData,
        ...appearanceData,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        road: true,
        number: true,
        localZipCode: true,
        state: true,
        complement: true,
        document: true,
        logo: true,
        accentColor: true,
        isActive: true,
        userMainId: true,
        ...footerSelect,
        ...appearanceSelect,
      },
    });

    return updatedChurch;
  }

  // Cargo de igreja com MEMBER_CREATE/MEMBER_EDIT/MEMBER_DELETE tambem da
  // acesso, alem do flag legado canManageMembers e de pastor/admin/super
  // (estes ja cobertos por hasPermission via isPrivilegedRole). Sem uma acao
  // especifica, basta ter qualquer uma das tres (ex: listar membros).
  private async getChurchMemberManager(
    request: FastifyRequest,
    permission?: PermissionKey,
  ) {
    const userId = getAuthUserId(request);
    const context =
      request.churchContext ?? (await resolveActiveChurchContext(request, userId));
    const user = await $prismaClient.user.findUnique({
      where: {
        id: userId,
      },
      include: {
        crunch: true,
      },
    });

    if (!user) {
      throw new DomainError("Usuário não encontrado");
    }

    if (!context.activeChurchId) {
      throw new DomainError("Usuário não possui igreja vinculada");
    }

    const permissionsToCheck: PermissionKey[] = permission
      ? [permission]
      : ["MEMBER_CREATE", "MEMBER_EDIT", "MEMBER_DELETE"];
    const canManage =
      context.canManageMembers ||
      permissionsToCheck.some((key) => hasPermission(context, key));

    if (!canManage) {
      throw new DomainError("Usuário não possui permissão para gerenciar membros");
    }

    return {
      ...user,
      crunchId: context.activeChurchId,
      role: context.role,
      canManageMembers: context.canManageMembers,
      roles: context.roles,
    };
  }

  private async getMemberPermissionManager(request: FastifyRequest) {
    const user = await this.getChurchMemberManager(request);
    const canEditPermissions =
      user.role === "PASTOR" ||
      user.role === "ADMIN" ||
      user.role === "SUPER_ADMIN";

    if (!canEditPermissions) {
      throw new DomainError("Apenas pastores ou admins podem alterar permissões");
    }

    return user;
  }

  async getChurchMembers(request: FastifyRequest) {
    const manager = await this.getChurchMemberManager(request);

    const memberships = await $prismaClient.churchMembership.findMany({
      where: {
        crunchId: manager.crunchId,
        isActive: true,
      },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        role: true,
        canManageMembers: true,
        createdAt: true,
        membershipRoles: {
          include: {
            churchRole: {
              select: {
                id: true,
                name: true,
                scope: true,
                departmentId: true,
                permissions: true,
              },
            },
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            unavailableDates: {
              select: {
                date: true,
              },
            },
          },
        },
      },
    });

    return memberships.map((membership) => ({
      id: membership.user.id,
      name: membership.user.name,
      email: membership.user.email,
      phone: membership.user.phone,
      role: membership.role,
      canManageMembers: membership.canManageMembers,
      createdAt: membership.createdAt,
      roles: membership.membershipRoles.map((mr) => ({
        id: mr.churchRole.id,
        name: mr.churchRole.name,
        scope: mr.churchRole.scope,
        departmentId: mr.churchRole.departmentId,
        permissions: mr.churchRole.permissions,
      })),
      unavailableDates: membership.user.unavailableDates.map((item) =>
        item.date.toISOString().slice(0, 10),
      ),
    }));
  }

  // Cria a conta no app ja ligada a esta igreja. Se a pessoa ja esta no rol
  // (rosterMemberId, ou mesmo e-mail/telefone), a conta e LIGADA a esse
  // registro em vez de criar uma pessoa duplicada. Sem senha informada, gera
  // uma senha temporaria e devolve para quem esta cadastrando repassar.
  async createChurchMember(request: FastifyRequest) {
    const manager = await this.getChurchMemberManager(request, "MEMBER_CREATE");
    const body = (request.body ?? {}) as {
      name?: string;
      email?: string;
      phone?: string;
      password?: string;
      rosterMemberId?: string;
    };

    if (!body.name?.trim()) {
      throw new DomainError("Nome do membro é obrigatório");
    }

    if (!body.email?.trim()) {
      throw new DomainError("Email do membro é obrigatório");
    }

    const normalizedEmail = body.email.trim().toLowerCase();
    if (!z.string().email().safeParse(normalizedEmail).success) {
      throw new DomainError("E-mail inválido");
    }

    const providedPassword = body.password?.trim();
    if (providedPassword && providedPassword.length < 6) {
      throw new DomainError("Senha temporária deve ter pelo menos 6 caracteres");
    }
    const password = providedPassword || generateTemporaryPassword();

    if (body.rosterMemberId) {
      const rosterMember = await $prismaClient.rosterMember.findFirst({
        where: { id: body.rosterMemberId, crunchId: manager.crunchId },
        select: { id: true, userId: true },
      });
      if (!rosterMember) throw new DomainError("Pessoa não encontrada no rol");
      if (rosterMember.userId) throw new DomainError("Esta pessoa já tem acesso ao app");
    }

    const existingUser = await $prismaClient.user.findUnique({
      where: {
        email: normalizedEmail,
      },
    });

    if (existingUser) {
      throw new DomainError("Já existe um usuário com esse email");
    }

    const identityProvider = new KeycloakProvider();
    const keycloakId = await identityProvider.createUser(
      normalizedEmail,
      body.name.trim(),
      password,
    );

    try {
      const createdUser = await $prismaClient.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            id: keycloakId,
            name: body.name!.trim(),
            email: normalizedEmail,
            phone: body.phone?.trim() || null,
            role: "MEMBER",
            canManageMembers: false,
            mustChangePassword: true,
            crunchId: manager.crunchId,
            churchMemberships: {
              create: {
                crunchId: manager.crunchId!,
                role: "MEMBER",
                canManageMembers: false,
                isPrimary: true,
              },
            },
          },
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            canManageMembers: true,
            mustChangePassword: true,
            createdAt: true,
          },
        });

        const rosterMember = await ensureRosterMemberForUser(
          tx,
          manager.crunchId!,
          { id: user.id, name: user.name, email: user.email, phone: user.phone },
          { rosterMemberId: body.rosterMemberId ?? null },
        );

        return { ...user, rosterMemberId: rosterMember?.id ?? null };
      });

      return {
        ...createdUser,
        // So devolve a senha quando foi gerada aqui - quem digitou ja sabe.
        temporaryPassword: providedPassword ? null : password,
      };
    } catch (error) {
      await identityProvider.deleteUser(keycloakId).catch(() => undefined);
      throw error;
    }
  }

  // Membros que se auto-cadastraram pelo link de convite
  // (churchInviteAdapters.ts#registerByCode) e ainda nao foram aprovados -
  // membership fica isActive:false ate um pastor/admin aprovar aqui.
  async listPendingMembers(request: FastifyRequest) {
    const manager = await this.getChurchMemberManager(request, "MEMBER_CREATE");

    const memberships = await $prismaClient.churchMembership.findMany({
      where: {
        crunchId: manager.crunchId,
        isActive: false,
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        createdAt: true,
        user: {
          select: { id: true, name: true, email: true, phone: true },
        },
      },
    });

    return memberships.map((membership) => ({
      membershipId: membership.id,
      requestedAt: membership.createdAt,
      id: membership.user.id,
      name: membership.user.name,
      email: membership.user.email,
      phone: membership.user.phone,
    }));
  }

  async approveMember(request: FastifyRequest) {
    const manager = await this.getChurchMemberManager(request, "MEMBER_CREATE");
    const { id } = request.params as { id?: string };
    if (!id) throw new DomainError("Membro não informado");

    const membership = await $prismaClient.churchMembership.findFirst({
      where: { id, crunchId: manager.crunchId, isActive: false },
    });

    if (!membership) throw new DomainError("Solicitação pendente não encontrada");

    const rosterMember = await $prismaClient.$transaction(async (tx) => {
      await tx.churchMembership.update({
        where: { id: membership.id },
        data: { isActive: true },
      });

      const user = await tx.user.findUnique({
        where: { id: membership.userId },
        select: { id: true, name: true, email: true, phone: true },
      });
      if (!user) return null;

      // Entra no rol ja aprovado - e, se a pessoa ja estava la como
      // visitante (mesmo e-mail/telefone), a conta e ligada a esse registro.
      return ensureRosterMemberForUser(tx, manager.crunchId!, user);
    });

    await this.notifyMembershipApproved(membership.userId, manager.crunchId);

    return { success: true, rosterMemberId: rosterMember?.id ?? null };
  }

  // Avisa quem pediu para entrar (in-app + push) que o pedido foi aprovado.
  // Falha no aviso nao desfaz a aprovacao.
  private async notifyMembershipApproved(userId: string, crunchId: string) {
    try {
      const church = await $prismaClient.crunch.findUnique({
        where: { id: crunchId },
        select: { name: true },
      });

      await pushNotificationService.sendToUsers([userId], {
        title: "Você foi aprovado!",
        body: church?.name
          ? `Agora você faz parte da ${church.name}. Toque para entrar.`
          : "Toque para entrar.",
        url: "/",
        type: "membership_approved",
      });
    } catch (error) {
      console.error("Erro ao notificar aprovação de membro", error);
    }
  }

  // So remove o vinculo pendente com essa igreja - a conta em si (e outras
  // memberships que a pessoa ja tenha) continua existindo, ela so nao entra
  // nessa igreja.
  async rejectMember(request: FastifyRequest) {
    const manager = await this.getChurchMemberManager(request, "MEMBER_CREATE");
    const { id } = request.params as { id?: string };
    if (!id) throw new DomainError("Membro não informado");

    const membership = await $prismaClient.churchMembership.findFirst({
      where: { id, crunchId: manager.crunchId, isActive: false },
    });

    if (!membership) throw new DomainError("Solicitação pendente não encontrada");

    await $prismaClient.churchMembership.delete({ where: { id: membership.id } });

    return { success: true };
  }

  async updateChurchMemberPermissions(request: FastifyRequest) {
    const manager = await this.getMemberPermissionManager(request);
    const { id } = request.params as { id?: string };
    const body = request.body as {
      canManageMembers?: boolean;
    };

    if (!id) {
      throw new DomainError("Membro não informado");
    }

    if (typeof body.canManageMembers !== "boolean") {
      throw new DomainError("Permissão inválida");
    }

    const membership = await $prismaClient.churchMembership.findUnique({
      where: {
        userId_crunchId: {
          userId: id,
          crunchId: manager.crunchId!,
        },
      },
      include: {
        user: true,
        crunch: true,
      },
    });

    if (!membership) {
      throw new DomainError("Membro não encontrado nesta igreja");
    }

    if (membership.crunch?.userMainId === membership.userId) {
      throw new DomainError("Não é possível alterar as permissões do pastor titular");
    }

    if (membership.role === "SUPER_ADMIN" && manager.role !== "SUPER_ADMIN") {
      throw new DomainError("Nao e possivel alterar um usuario super admin");
    }

    const updatedMembership = await $prismaClient.churchMembership.update({
      where: {
        id: membership.id,
      },
      data: {
        canManageMembers: body.canManageMembers,
      },
      select: {
        role: true,
        canManageMembers: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
      },
    });

    if (membership.user.crunchId === manager.crunchId) {
      await $prismaClient.user.update({
        where: { id: membership.userId },
        data: { canManageMembers: body.canManageMembers },
      });
    }

    return {
      id: updatedMembership.user.id,
      name: updatedMembership.user.name,
      email: updatedMembership.user.email,
      phone: updatedMembership.user.phone,
      role: updatedMembership.role,
      canManageMembers: updatedMembership.canManageMembers,
      createdAt: updatedMembership.createdAt,
    };
  }

  async updateChurchMember(request: FastifyRequest) {
    const manager = await this.getChurchMemberManager(request, "MEMBER_EDIT");
    const { id } = request.params as { id?: string };
    const body = request.body as {
      name?: string;
      email?: string;
      phone?: string | null;
      role?: string;
    };

    if (!id) {
      throw new DomainError("Membro nao informado");
    }

    const membership = await $prismaClient.churchMembership.findUnique({
      where: {
        userId_crunchId: {
          userId: id,
          crunchId: manager.crunchId!,
        },
      },
      include: {
        user: true,
        crunch: true,
      },
    });

    if (!membership) {
      throw new DomainError("Membro nao encontrado nesta igreja");
    }

    const member = membership.user;

    if (membership.crunch?.userMainId === member.id) {
      throw new DomainError("Nao e possivel editar o pastor titular por este fluxo");
    }

    if (membership.role === "SUPER_ADMIN" && manager.role !== "SUPER_ADMIN") {
      throw new DomainError("Nao e possivel editar um usuario super admin");
    }

    if (body.name !== undefined && !body.name.trim()) {
      throw new DomainError("Nome do membro e obrigatorio");
    }

    if (body.email !== undefined && !body.email.trim()) {
      throw new DomainError("Email do membro e obrigatorio");
    }

    // O tipo (MEMBER/PASTOR) so muda quando realmente mudou: o formulario
    // antigo mandava o tipo em todo "Salvar" e um ADMIN virava MEMBER sem
    // ninguem pedir. Admin/super admin nunca sao rebaixados por aqui.
    const requestedRole =
      body.role !== undefined ? body.role.trim() || "MEMBER" : undefined;
    const nextRole =
      requestedRole !== undefined && requestedRole !== membership.role
        ? requestedRole
        : undefined;

    if (
      nextRole !== undefined &&
      (membership.role === "ADMIN" || membership.role === "SUPER_ADMIN")
    ) {
      throw new DomainError("O tipo de um administrador não pode ser alterado por este formulário");
    }

    if (
      nextRole !== undefined &&
      manager.role !== "PASTOR" &&
      manager.role !== "ADMIN" &&
      manager.role !== "SUPER_ADMIN"
    ) {
      throw new DomainError("Apenas pastores ou admins podem alterar cargos");
    }

    if (nextRole !== undefined && !["MEMBER", "PASTOR"].includes(nextRole)) {
      throw new DomainError("Cargo invalido");
    }

    const normalizedEmail = body.email?.trim().toLowerCase();

    if (normalizedEmail && normalizedEmail !== member.email) {
      const existingUser = await $prismaClient.user.findUnique({
        where: {
          email: normalizedEmail,
        },
      });

      if (existingUser) {
        throw new DomainError("Ja existe um usuario com esse email");
      }
    }

    const updated = await $prismaClient.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: {
          id: member.id,
        },
        data: {
          ...(body.name !== undefined ? { name: body.name.trim() } : {}),
          ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
          ...(body.phone !== undefined ? { phone: body.phone?.trim() || null } : {}),
          ...(nextRole !== undefined && member.crunchId === manager.crunchId
            ? { role: nextRole }
            : {}),
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          createdAt: true,
        },
      });

      const updatedMembership = await tx.churchMembership.update({
        where: { id: membership.id },
        data: {
          ...(nextRole !== undefined ? { role: nextRole } : {}),
        },
        select: {
          role: true,
          canManageMembers: true,
        },
      });

      return { updatedUser, updatedMembership };
    });

    return {
      ...updated.updatedUser,
      role: updated.updatedMembership.role,
      canManageMembers: updated.updatedMembership.canManageMembers,
    };
  }

  async deleteChurchMember(request: FastifyRequest) {
    const manager = await this.getChurchMemberManager(request, "MEMBER_DELETE");
    const { id } = request.params as { id?: string };

    if (!id) {
      throw new DomainError("Membro nao informado");
    }

    const membership = await $prismaClient.churchMembership.findUnique({
      where: {
        userId_crunchId: {
          userId: id,
          crunchId: manager.crunchId!,
        },
      },
      include: {
        user: true,
        crunch: true,
      },
    });

    if (!membership) {
      throw new DomainError("Membro nao encontrado nesta igreja");
    }

    if (membership.crunch?.userMainId === membership.userId) {
      throw new DomainError("Nao e possivel remover o pastor titular");
    }

    if (membership.role === "SUPER_ADMIN" && manager.role !== "SUPER_ADMIN") {
      throw new DomainError("Nao e possivel remover um usuario super admin");
    }

    await $prismaClient.$transaction(async (tx) => {
      await tx.churchMembership.delete({
        where: {
          id: membership.id,
        },
      });

      // "Remover da igreja": a pessoa continua no rol como desligada (o
      // historico de visitas e acolhimento fica), so perde o acesso.
      await tx.rosterMember.updateMany({
        where: { userId: membership.userId, crunchId: manager.crunchId! },
        data: { status: "FORMER", leftAt: new Date() },
      });

      if (membership.user.crunchId === manager.crunchId) {
        const nextMembership = await tx.churchMembership.findFirst({
          where: {
            userId: membership.userId,
            isActive: true,
          },
          orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
        });

        await tx.user.update({
          where: { id: membership.userId },
          data: {
            crunchId: nextMembership?.crunchId ?? null,
            role: nextMembership?.role ?? "MEMBER",
            canManageMembers: nextMembership?.canManageMembers ?? false,
          },
        });
      }
    });

    return { success: true };
  }

  // "Gerar senha temporaria" no perfil da pessoa: quem cadastra membros
  // (MEMBER_CREATE) gera uma senha nova para quem esqueceu a sua. A pessoa e
  // obrigada a trocar no proximo acesso. Nao vale para si mesmo, para o
  // pastor titular, para admins da plataforma nem (sem ser pastor/admin) para
  // outro pastor.
  async resetChurchMemberPassword(request: FastifyRequest) {
    const manager = await this.getChurchMemberManager(request, "MEMBER_CREATE");
    const { id } = request.params as { id?: string };
    if (!id) throw new DomainError("Membro não informado");

    if (id === manager.id) {
      throw new DomainError("Para trocar a sua própria senha, use Minhas preferências");
    }

    const membership = await $prismaClient.churchMembership.findUnique({
      where: { userId_crunchId: { userId: id, crunchId: manager.crunchId! } },
      include: { user: true, crunch: true },
    });

    if (!membership || !membership.isActive) {
      throw new DomainError("Membro não encontrado nesta igreja");
    }

    if (membership.crunch?.userMainId === membership.userId) {
      throw new DomainError("Não é possível gerar senha para o pastor titular");
    }

    if (membership.role === "ADMIN" || membership.role === "SUPER_ADMIN") {
      throw new DomainError("Não é possível gerar senha para um administrador");
    }

    const managerIsPrivileged = ["PASTOR", "ADMIN", "SUPER_ADMIN"].includes(manager.role);
    if (membership.role === "PASTOR" && !managerIsPrivileged) {
      throw new DomainError("Só o pastor pode gerar senha para outro pastor");
    }

    if (membership.user.isDemoUser) {
      throw new DomainError("Não é possível alterar a senha do usuário demo");
    }

    const temporaryPassword = generateTemporaryPassword();
    const identityProvider = new KeycloakProvider();

    try {
      await identityProvider.updatePassword(membership.userId, temporaryPassword);
    } catch {
      throw new DomainError("Não foi possível gerar a nova senha agora. Tente de novo em instantes.");
    }

    await $prismaClient.user.update({
      where: { id: membership.userId },
      data: { mustChangePassword: true },
    });

    return { success: true, temporaryPassword };
  }

  async createUser(request: FastifyRequest): Promise<{ id: string }> {
    const bodyData = request.body as Omit<UserDTO, "id" | "created_at"> & {
      password?: string;
    };

    const identityProvider = new KeycloakProvider();
    const userId = bodyData.password
      ? await identityProvider.createUser(
          bodyData.email,
          bodyData.name,
          bodyData.password,
        )
      : crypto.randomUUID();

    const props = {
      ...bodyData,
      id: userId,
    };

    const userEntity = User.create(props);

    return await createUserUseCase.execute(userEntity);
  }

  async deleteUser(request: FastifyRequest): Promise<void> {
    const { id } = request.body as { id: string };

    if (!id) {
      throw new Error("O ID do usuário não foi enviado no corpo da requisição");
    }

    await deleteUserUseCase.execute(id);
  }

  async getAllUsers(): Promise<User[]> {
    const users = await getAllUserUseCase.execute();

    if (!users) {
      throw new Error("Nenhum usuário encontrado");
    }

    return users;
  }

  async getUserById(request: FastifyRequest): Promise<User> {
    const { id } = request.body as { id: string };

    if (!id) {
      throw new Error("O ID do usuário não foi enviado no corpo da requisição");
    }

    const user = await getUserByIdUseCase.execute(id);

    if (!user) {
      throw new Error("Usuário não encontrado");
    }

    return user;
  }

  async updateUser(request: FastifyRequest): Promise<void> {
    const props = request.body as UserDTO;

    if (!props.id) {
      throw new Error("O ID do usuário é obrigatório para atualização.");
    }

    await updateUserService.handle(props);
  }
}
