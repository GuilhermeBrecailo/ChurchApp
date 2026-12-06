import type { CustomFetch } from "../types/nuxt";
import type { ApiResponse } from "./useTypes";
import { useNuxtApp, useRuntimeConfig } from "#app";
import { useAuth } from "./useAuth";
import type { DepartmentScheduleConfig } from "../app/utils/departmentScheduleConfig";

export const DEPARTMENT_MODULE_OPTIONS = [
  { value: "SCHEDULES", label: "Escalas" },
  { value: "TASKS", label: "Tarefas" },
  { value: "RESOURCES", label: "Recursos" },
  { value: "SONGS", label: "Músicas" },
  { value: "CLASSES", label: "Aulas" },
];

export interface ChurchDepartment {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
  /** Módulos ativos. Vazio/ausente = ministério antigo, tudo habilitado. */
  modules?: string[];
  scheduleConfig?: DepartmentScheduleConfig | null;
  leaderId: string;
  canManageSchedule?: boolean;
  canManageSongs?: boolean;
  /** true quando o usuario logado e membro deste ministerio */
  isMember?: boolean;
  membersCount?: number;
  schedulesCount?: number;
  tasksCount?: number;
  resourcesCount?: number;
  songsCount?: number;
  leader: {
    id: string;
    name: string;
    email: string;
  };
}


export interface DepartmentMember {
  id: string;
  membershipId?: string;
  name: string;
  email: string;
  role?: string;
}

interface DepartmentMemberResponse {
  id: string;
  function?: string | null;
  isPrimary?: boolean;
  user?: {
    id: string;
    name: string;
    email: string;
  };
}
export interface DepartmentTask {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  dueDate?: string | null;
  createdAt?: string;
  assigneeId?: string | null;
  assignee?: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface DepartmentSchedule {
  id: string;
  date: string;
  description: string;
  arrivalAt?: string | null;
  rehearsalAt?: string | null;
  rehearsalNotes?: string | null;
  isCommunionService?: boolean;
  createdAt?: string;
  departmentId: string;
  department?: {
    id: string;
    name: string;
    type: string;
    leaderId?: string;
  };
  assignments?: {
    id: string;
    role: string;
    userId: string;
    viewedAt?: string | null;
    confirmationStatus?: "PENDING" | "CONFIRMED" | string;
    confirmedAt?: string | null;
    declineReason?: string | null;
    attendanceStatus?: "PENDING" | "PRESENT" | "ABSENT" | string;
    attendedAt?: string | null;
    user: {
      id: string;
      name: string;
      email: string;
    };
  }[];
  mediaItems?: {
    id: string;
    mediaItemId: string;
    observation?: string | null;
    startedByUserId?: string | null;
    startedBy?: { id: string; name: string } | null;
    mediaItem: DepartmentResource | DepartmentSong;
  }[];
  serviceOccurrenceId?: string | null;
  serviceOccurrence?: { id: string; serviceTimeId: string | null } | null;
}

export interface ScheduleAssignmentConflict {
  userId: string;
  userName: string;
  departmentName: string;
  role: string;
  scheduleId: string;
  scheduleDescription: string;
}

export interface DepartmentScheduleChecklistItem {
  id: string;
  title: string;
  assigneeId?: string | null;
  assignee?: { id: string; name: string } | null;
  dueAt?: string | null;
  isComplete: boolean;
  completedAt?: string | null;
  isApplicable: boolean;
  templateKey?: string | null;
  order: number;
}

export interface DepartmentResource {
  id: string;
  title: string;
  url: string;
  category: string;
  metadata?: {
    notes?: string;
    pdf?: DepartmentPdfMetadata | null;
  } | null;
  departmentId: string;
}

export interface DepartmentSong {
  id: string;
  title: string;
  url: string;
  category: "MUSIC";
  metadata?: {
    artist?: string;
    key?: string;
    bpm?: string;
    songCategory?: string;
    notes?: string;
    lyrics?: string;
    chords?: string;
    keyboardChords?: string;
    pdf?: DepartmentPdfMetadata | null;
    mediaLink?: string;
    mixSources?: string[];
  } | null;
  departmentId: string;
}

export interface DepartmentPdfMetadata {
  url: string;
  key?: string;
  fileName?: string;
  mimeType?: string;
  size?: number;
}

export interface UploadedDepartmentPdf extends DepartmentPdfMetadata {
  key: string;
  fileName: string;
  mimeType: string;
  size: number;
}

export interface CifraClubSongImport {
  title: string;
  artist: string;
  key: string;
  bpm: string;
  songCategory: string;
  url: string;
  notes: string;
  lyrics: string;
  chords: string;
  keyboardChords: string;
  source: "cifraclub";
  youtubeUrl?: string;
}

export interface PdfSongSuggestion {
  title: string;
  artist: string;
  key: string;
  lyrics: string;
  chords: string;
}

export interface SongPreference {
  id: string | null;
  personalKey?: string | null;
  chords?: string | null;
  notes?: string | null;
  transposeSteps?: number;
  updatedAt?: string | null;
}

export interface MySongPreference extends SongPreference {
  mediaItem: { id: string };
}

interface CreateDepartmentDTO {
  name: string;
  leaderId: string;
  type: string;
  modules?: string[];
  scheduleConfig?: DepartmentScheduleConfig;
}

interface UpdateDepartmentDTO {
  name?: string;
  leaderId?: string;
  type?: string;
  isActive?: boolean;
  modules?: string[];
  scheduleConfig?: DepartmentScheduleConfig;
}

interface CreateDepartmentTaskDTO {
  title: string;
  description?: string;
  priority?: string;
  dueDate?: string;
  assigneeId?: string;
}

interface UpdateDepartmentTaskDTO {
  title?: string;
  description?: string | null;
  status?: string;
  priority?: string;
  dueDate?: string | null;
  assigneeId?: string | null;
}

interface CreateDepartmentScheduleDTO {
  title: string;
  date: string;
  time?: string;
  departmentId?: string;
  songIds?: string[];
  resourceIds?: string[];
  rehearsalDate?: string | null;
  rehearsalTime?: string | null;
  rehearsalNotes?: string | null;
  arrivalTime?: string | null;
  serviceOccurrenceId?: string;
  isCommunionService?: boolean;
}

interface UpdateDepartmentScheduleDTO {
  title?: string;
  description?: string;
  date?: string;
  time?: string;
  departmentId?: string;
  songIds?: string[];
  resourceIds?: string[];
  rehearsalDate?: string | null;
  rehearsalTime?: string | null;
  rehearsalNotes?: string | null;
  arrivalTime?: string | null;
  serviceOccurrenceId?: string | null;
  isCommunionService?: boolean;
}

interface CreateDepartmentResourceDTO {
  title: string;
  url: string;
  category?: string;
  notes?: string;
  pdfUrl?: string;
  pdfKey?: string;
  pdfFileName?: string;
  pdfMimeType?: string;
  pdfSize?: number;
}

interface UpdateDepartmentResourceDTO {
  title?: string;
  url?: string;
  category?: string;
  notes?: string | null;
  pdfUrl?: string | null;
  pdfKey?: string | null;
  pdfFileName?: string | null;
  pdfMimeType?: string | null;
  pdfSize?: number | null;
  removePdf?: boolean;
}

interface CreateDepartmentSongDTO {
  title: string;
  artist?: string;
  key?: string;
  bpm?: string;
  songCategory?: string;
  url?: string;
  notes?: string;
  lyrics?: string;
  chords?: string;
  keyboardChords?: string;
  mediaLink?: string;
  pdfUrl?: string;
  pdfKey?: string;
  pdfFileName?: string;
  pdfMimeType?: string;
  pdfSize?: number;
}

interface CreateSongMixDTO {
  title: string;
  primaryMediaItemId: string;
  secondaryMediaItemId: string;
}

interface UpdateDepartmentSongDTO {
  title?: string;
  artist?: string;
  key?: string;
  bpm?: string | null;
  songCategory?: string;
  url?: string | null;
  notes?: string | null;
  lyrics?: string | null;
  chords?: string | null;
  keyboardChords?: string | null;
  mediaLink?: string | null;
  pdfUrl?: string | null;
  pdfKey?: string | null;
  pdfFileName?: string | null;
  pdfMimeType?: string | null;
  pdfSize?: number | null;
  removePdf?: boolean;
}

interface UpdateScheduleAssignmentsDTO {
  assignments: {
    id?: string;
    userId: string;
    role: string;
  }[];
}

interface UpdateMyScheduleAssignmentDTO {
  action: "VIEWED" | "CONFIRMED" | "DECLINED" | "MAYBE" | "SWAP_REQUESTED";
  declineReason?: string;
}

interface UpdateScheduleAssignmentAttendanceDTO {
  attendanceStatus: "PENDING" | "PRESENT" | "ABSENT";
}

interface CreateScheduleChecklistItemDTO {
  title: string;
  assigneeId?: string | null;
  dueAt?: string | null;
}

interface UpdateScheduleChecklistItemDTO {
  title?: string;
  assigneeId?: string | null;
  dueAt?: string | null;
  isComplete?: boolean;
}

interface SendScheduleReminderResponse {
  success: boolean;
  notifiedCount: number;
}

interface ImportCifraClubSongDTO {
  title?: string;
  artist?: string;
  url?: string;
}

interface UpdateSongPreferenceDTO {
  personalKey?: string | null;
  chords?: string | null;
  notes?: string | null;
  transposeSteps?: number;
}

export const useDepartments = () => {
  const config = useRuntimeConfig();
  const { access_token } = useAuth();

  const { $customFetch } = useNuxtApp() as unknown as {
    $customFetch: CustomFetch;
  };

  const authHeaders = () => ({
    "Content-Type": "application/json",
    ...(access_token.value
      ? { Authorization: `Bearer ${access_token.value}` }
      : {}),
  });

  const authOnlyHeaders = () => ({
    ...(access_token.value
      ? { Authorization: `Bearer ${access_token.value}` }
      : {}),
  });

  const getDepartments = async (): Promise<ApiResponse<ChurchDepartment[]>> => {
    return await $customFetch<ChurchDepartment[]>(
      `${config.public.URL_BACKEND}/api/church/departments`,
      {
        method: "GET",
        headers: authHeaders(),
      },
    );
  };

  const createDepartment = async (
    department: CreateDepartmentDTO,
  ): Promise<ApiResponse<ChurchDepartment>> => {
    return await $customFetch<ChurchDepartment>(
      `${config.public.URL_BACKEND}/api/church/departments`,
      {
        method: "POST",
        headers: authHeaders(),
        body: department,
      },
    );
  };

  const getDepartmentById = async (
    id: string,
  ): Promise<ApiResponse<ChurchDepartment>> => {
    return await $customFetch<ChurchDepartment>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}`,
      {
        method: "GET",
        headers: authHeaders(),
      },
    );
  };

  const updateDepartment = async (
    id: string,
    department: UpdateDepartmentDTO,
  ): Promise<ApiResponse<ChurchDepartment>> => {
    return await $customFetch<ChurchDepartment>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: department,
      },
    );
  };

  const deleteDepartment = async (
    id: string,
  ): Promise<ApiResponse<{ success: boolean }>> => {
    return await $customFetch<{ success: boolean }>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}`,
      {
        method: "DELETE",
        headers: authOnlyHeaders(),
      },
    );
  };


  const getDepartmentMembers = async (
    id: string,
  ): Promise<ApiResponse<DepartmentMember[]>> => {
    const response = await $customFetch<DepartmentMemberResponse[]>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}/schedule-managers`,
      {
        method: "GET",
        headers: authHeaders(),
      },
    );

    return {
      ...response,
      data: response.data?.map((membership) => ({
        id: membership.user?.id ?? membership.id,
        membershipId: membership.id,
        name: membership.user?.name ?? "",
        email: membership.user?.email ?? "",
        role: membership.function ?? undefined,
      })),
    };
  };

  const addDepartmentMember = async (
    departmentId: string,
    userId: string,
  ): Promise<ApiResponse<DepartmentMember>> => {
    const response = await $customFetch<DepartmentMemberResponse>(
      `${config.public.URL_BACKEND}/api/church/departments/${departmentId}/members`,
      {
        method: "POST",
        headers: authHeaders(),
        body: { userId },
      },
    );

    return {
      ...response,
      data: response.data
        ? {
            id: response.data.user?.id ?? userId,
            membershipId: response.data.id,
            name: response.data.user?.name ?? "",
            email: response.data.user?.email ?? "",
            role: response.data.function ?? undefined,
          }
        : undefined,
    };
  };

  const removeDepartmentMember = async (
    departmentId: string,
    userId: string,
  ): Promise<ApiResponse<{ success: boolean }>> => {
    return await $customFetch<{ success: boolean }>(
      `${config.public.URL_BACKEND}/api/church/departments/${departmentId}/members/${userId}`,
      {
        method: "DELETE",
        headers: authOnlyHeaders(),
      },
    );
  };

  const getDepartmentTasks = async (
    id: string,
  ): Promise<ApiResponse<DepartmentTask[]>> => {
    return await $customFetch<DepartmentTask[]>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}/tasks`,
      {
        method: "GET",
        headers: authHeaders(),
      },
    );
  };

  const createDepartmentTask = async (
    id: string,
    task: CreateDepartmentTaskDTO,
  ): Promise<ApiResponse<DepartmentTask>> => {
    return await $customFetch<DepartmentTask>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}/tasks`,
      {
        method: "POST",
        headers: authHeaders(),
        body: task,
      },
    );
  };

  const updateDepartmentTask = async (
    departmentId: string,
    taskId: string,
    task: UpdateDepartmentTaskDTO,
  ): Promise<ApiResponse<DepartmentTask>> => {
    return await $customFetch<DepartmentTask>(
      `${config.public.URL_BACKEND}/api/church/departments/${departmentId}/tasks/${taskId}`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: task,
      },
    );
  };

  const deleteDepartmentTask = async (
    departmentId: string,
    taskId: string,
  ): Promise<ApiResponse<{ success: boolean }>> => {
    return await $customFetch<{ success: boolean }>(
      `${config.public.URL_BACKEND}/api/church/departments/${departmentId}/tasks/${taskId}`,
      {
        method: "DELETE",
        headers: authOnlyHeaders(),
      },
    );
  };

  const getDepartmentSchedules = async (
    id: string,
  ): Promise<ApiResponse<DepartmentSchedule[]>> => {
    return await $customFetch<DepartmentSchedule[]>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}/schedules`,
      {
        method: "GET",
        headers: authHeaders(),
      },
    );
  };

  const createDepartmentSchedule = async (
    id: string,
    schedule: CreateDepartmentScheduleDTO,
  ): Promise<ApiResponse<DepartmentSchedule>> => {
    return await $customFetch<DepartmentSchedule>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}/schedules`,
      {
        method: "POST",
        headers: authHeaders(),
        body: schedule,
      },
    );
  };

  const getChurchSchedules = async (): Promise<
    ApiResponse<DepartmentSchedule[]>
  > => {
    return await $customFetch<DepartmentSchedule[]>(
      `${config.public.URL_BACKEND}/api/church/schedules`,
      {
        method: "GET",
        headers: authHeaders(),
      },
    );
  };

  const createChurchSchedule = async (
    schedule: CreateDepartmentScheduleDTO,
  ): Promise<ApiResponse<DepartmentSchedule>> => {
    return await $customFetch<DepartmentSchedule>(
      `${config.public.URL_BACKEND}/api/church/schedules`,
      {
        method: "POST",
        headers: authHeaders(),
        body: schedule,
      },
    );
  };

  const updateScheduleAssignments = async (
    scheduleId: string,
    payload: UpdateScheduleAssignmentsDTO,
  ): Promise<ApiResponse<DepartmentSchedule>> => {
    return await $customFetch<DepartmentSchedule>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/assignments`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: payload,
      },
    );
  };

  const getScheduleAssignmentConflicts = async (
    scheduleId: string,
    userIds: string[],
  ): Promise<ApiResponse<ScheduleAssignmentConflict[]>> => {
    return await $customFetch<ScheduleAssignmentConflict[]>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/assignment-conflicts`,
      {
        method: "POST",
        headers: authHeaders(),
        body: { userIds },
      },
    );
  };

  const getScheduleChecklist = async (
    scheduleId: string,
  ): Promise<ApiResponse<DepartmentScheduleChecklistItem[]>> => {
    return await $customFetch<DepartmentScheduleChecklistItem[]>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/checklist`,
      { method: "GET", headers: authHeaders() },
    );
  };

  const createScheduleChecklistItem = async (
    scheduleId: string,
    payload: CreateScheduleChecklistItemDTO,
  ): Promise<ApiResponse<DepartmentScheduleChecklistItem>> => {
    return await $customFetch<DepartmentScheduleChecklistItem>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/checklist`,
      { method: "POST", headers: authHeaders(), body: payload },
    );
  };

  const updateScheduleChecklistItem = async (
    scheduleId: string,
    itemId: string,
    payload: UpdateScheduleChecklistItemDTO,
  ): Promise<ApiResponse<DepartmentScheduleChecklistItem>> => {
    return await $customFetch<DepartmentScheduleChecklistItem>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/checklist/${itemId}`,
      { method: "PATCH", headers: authHeaders(), body: payload },
    );
  };

  const deleteScheduleChecklistItem = async (
    scheduleId: string,
    itemId: string,
  ): Promise<ApiResponse<{ id: string }>> => {
    return await $customFetch<{ id: string }>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/checklist/${itemId}`,
      { method: "DELETE", headers: authOnlyHeaders() },
    );
  };

  const copyScheduleChecklistItems = async (
    scheduleId: string,
    sourceScheduleId: string,
  ): Promise<ApiResponse<{ count: number }>> => {
    return await $customFetch<{ count: number }>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/checklist/copy`,
      { method: "POST", headers: authHeaders(), body: { sourceScheduleId } },
    );
  };

  const updateMyScheduleAssignment = async (
    scheduleId: string,
    payload: UpdateMyScheduleAssignmentDTO,
  ): Promise<ApiResponse<NonNullable<DepartmentSchedule["assignments"]>[number]>> => {
    return await $customFetch<NonNullable<DepartmentSchedule["assignments"]>[number]>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/my-assignment`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: payload,
      },
    );
  };

  const sendScheduleReminder = async (
    scheduleId: string,
  ): Promise<ApiResponse<SendScheduleReminderResponse>> => {
    return await $customFetch<SendScheduleReminderResponse>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/reminders`,
      {
        method: "POST",
        headers: authOnlyHeaders(),
      },
    );
  };

  const updateScheduleAssignmentAttendance = async (
    scheduleId: string,
    assignmentId: string,
    payload: UpdateScheduleAssignmentAttendanceDTO,
  ): Promise<ApiResponse<NonNullable<DepartmentSchedule["assignments"]>[number]>> => {
    return await $customFetch<NonNullable<DepartmentSchedule["assignments"]>[number]>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/assignments/${assignmentId}/attendance`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: payload,
      },
    );
  };

  const updateChurchSchedule = async (
    scheduleId: string,
    schedule: UpdateDepartmentScheduleDTO,
  ): Promise<ApiResponse<DepartmentSchedule>> => {
    return await $customFetch<DepartmentSchedule>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: schedule,
      },
    );
  };

  const deleteChurchSchedule = async (
    scheduleId: string,
  ): Promise<ApiResponse<{ success: boolean }>> => {
    return await $customFetch<{ success: boolean }>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}`,
      {
        method: "DELETE",
        headers: authOnlyHeaders(),
      },
    );
  };

  const uploadDepartmentPdf = async (
    departmentId: string,
    file: File,
  ): Promise<ApiResponse<UploadedDepartmentPdf>> => {
    const formData = new FormData();
    formData.append("file", file);

    return await $customFetch<UploadedDepartmentPdf>(
      `${config.public.URL_BACKEND}/api/church/departments/${departmentId}/uploads/pdf`,
      {
        method: "POST",
        headers: authOnlyHeaders(),
        body: formData,
      },
    );
  };

  const getDepartmentResources = async (
    id: string,
  ): Promise<ApiResponse<DepartmentResource[]>> => {
    return await $customFetch<DepartmentResource[]>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}/resources`,
      {
        method: "GET",
        headers: authHeaders(),
      },
    );
  };

  const createDepartmentResource = async (
    id: string,
    resource: CreateDepartmentResourceDTO,
  ): Promise<ApiResponse<DepartmentResource>> => {
    return await $customFetch<DepartmentResource>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}/resources`,
      {
        method: "POST",
        headers: authHeaders(),
        body: resource,
      },
    );
  };

  const getDepartmentSongs = async (
    id: string,
  ): Promise<ApiResponse<DepartmentSong[]>> => {
    return await $customFetch<DepartmentSong[]>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}/songs`,
      {
        method: "GET",
        headers: authHeaders(),
      },
    );
  };

  const createDepartmentSong = async (
    id: string,
    song: CreateDepartmentSongDTO,
  ): Promise<ApiResponse<DepartmentSong>> => {
    return await $customFetch<DepartmentSong>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}/songs`,
      {
        method: "POST",
        headers: authHeaders(),
        body: song,
      },
    );
  };

  const createSongMix = async (
    id: string,
    payload: CreateSongMixDTO,
  ): Promise<ApiResponse<DepartmentSong>> => {
    return await $customFetch<DepartmentSong>(
      `${config.public.URL_BACKEND}/api/church/departments/${id}/songs/mix`,
      {
        method: "POST",
        headers: authHeaders(),
        body: payload,
      },
    );
  };

  const updateDepartmentSong = async (
    departmentId: string,
    songId: string,
    song: UpdateDepartmentSongDTO,
  ): Promise<ApiResponse<DepartmentSong>> => {
    return await $customFetch<DepartmentSong>(
      `${config.public.URL_BACKEND}/api/church/departments/${departmentId}/songs/${songId}`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: song,
      },
    );
  };

  const importCifraClubSong = async (
    departmentId: string,
    payload: ImportCifraClubSongDTO,
  ): Promise<ApiResponse<CifraClubSongImport>> => {
    return await $customFetch<CifraClubSongImport>(
      `${config.public.URL_BACKEND}/api/church/departments/${departmentId}/songs/cifraclub`,
      {
        method: "POST",
        headers: authHeaders(),
        body: payload,
      },
    );
  };
  const previewSongsFromPdf = async (
    departmentId: string,
    file: File,
  ): Promise<ApiResponse<{ songs: PdfSongSuggestion[] }>> => {
    const formData = new FormData();
    formData.append("file", file);

    return await $customFetch<{ songs: PdfSongSuggestion[] }>(
      `${config.public.URL_BACKEND}/api/church/departments/${departmentId}/songs/import-pdf/preview`,
      {
        method: "POST",
        headers: authOnlyHeaders(),
        body: formData,
      },
    );
  };

  const importSongsFromPdf = async (
    departmentId: string,
    songs: PdfSongSuggestion[],
  ): Promise<ApiResponse<{ songs: DepartmentSong[] }>> => {
    return await $customFetch<{ songs: DepartmentSong[] }>(
      `${config.public.URL_BACKEND}/api/church/departments/${departmentId}/songs/import-pdf/confirm`,
      {
        method: "POST",
        headers: authHeaders(),
        body: { songs },
      },
    );
  };

  const deleteDepartmentSong = async (
    departmentId: string,
    songId: string,
  ): Promise<ApiResponse<{ success: boolean }>> => {
    return await $customFetch<{ success: boolean }>(
      `${config.public.URL_BACKEND}/api/church/departments/${departmentId}/songs/${songId}`,
      {
        method: "DELETE",
        headers: authOnlyHeaders(),
      },
    );
  };

  const getSongPreference = async (
    songId: string,
  ): Promise<ApiResponse<SongPreference>> => {
    return await $customFetch<SongPreference>(
      `${config.public.URL_BACKEND}/api/church/songs/${songId}/preference`,
      {
        method: "GET",
        headers: authHeaders(),
      },
    );
  };

  const getMySongPreferences = async (): Promise<ApiResponse<MySongPreference[]>> => {
    return await $customFetch<MySongPreference[]>(
      `${config.public.URL_BACKEND}/api/church/my-song-preferences`,
      {
        method: "GET",
        headers: authHeaders(),
      },
    );
  };

  const updateSongPreference = async (
    songId: string,
    preference: UpdateSongPreferenceDTO,
  ): Promise<ApiResponse<SongPreference>> => {
    return await $customFetch<SongPreference>(
      `${config.public.URL_BACKEND}/api/church/songs/${songId}/preference`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: preference,
      },
    );
  };

  const updateDepartmentResource = async (
    departmentId: string,
    resourceId: string,
    resource: UpdateDepartmentResourceDTO,
  ): Promise<ApiResponse<DepartmentResource>> => {
    return await $customFetch<DepartmentResource>(
      `${config.public.URL_BACKEND}/api/church/departments/${departmentId}/resources/${resourceId}`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: resource,
      },
    );
  };

  const deleteDepartmentResource = async (
    departmentId: string,
    resourceId: string,
  ): Promise<ApiResponse<{ success: boolean }>> => {
    return await $customFetch<{ success: boolean }>(
      `${config.public.URL_BACKEND}/api/church/departments/${departmentId}/resources/${resourceId}`,
      {
        method: "DELETE",
        headers: authOnlyHeaders(),
      },
    );
  };

  const reorderScheduleMediaItems = async (
    scheduleId: string,
    items: { id: string; order: number }[],
  ): Promise<ApiResponse<{ ok: boolean }>> => {
    return await $customFetch<{ ok: boolean }>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/media-items/order`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: { items },
      },
    );
  };

  const setScheduleMediaItemLeader = async (
    scheduleId: string,
    itemId: string,
    startedByUserId: string | null,
  ): Promise<ApiResponse<{ ok: boolean }>> => {
    return await $customFetch<{ ok: boolean }>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/media-items/${itemId}/leader`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: { startedByUserId },
      },
    );
  };

  const setScheduleMediaItemObservation = async (
    scheduleId: string,
    itemId: string,
    observation: string | null,
  ): Promise<ApiResponse<{ ok: boolean; observation: string | null }>> => {
    return await $customFetch<{ ok: boolean; observation: string | null }>(
      `${config.public.URL_BACKEND}/api/church/schedules/${scheduleId}/media-items/${itemId}/observation`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: { observation },
      },
    );
  };

  return {
    getDepartments,
    createDepartment,
    getDepartmentById,
    updateDepartment,
    deleteDepartment,
    getDepartmentMembers,
    addDepartmentMember,
    removeDepartmentMember,
    getDepartmentTasks,
    createDepartmentTask,
    updateDepartmentTask,
    deleteDepartmentTask,
    getDepartmentSchedules,
    createDepartmentSchedule,
    getChurchSchedules,
    createChurchSchedule,
    updateChurchSchedule,
    deleteChurchSchedule,
    updateScheduleAssignments,
    getScheduleAssignmentConflicts,
    getScheduleChecklist,
    createScheduleChecklistItem,
    updateScheduleChecklistItem,
    deleteScheduleChecklistItem,
    copyScheduleChecklistItems,
    updateMyScheduleAssignment,
    sendScheduleReminder,
    updateScheduleAssignmentAttendance,
    uploadDepartmentPdf,
    getDepartmentResources,
    createDepartmentResource,
    updateDepartmentResource,
    deleteDepartmentResource,
    getDepartmentSongs,
    createDepartmentSong,
    createSongMix,
    updateDepartmentSong,
    deleteDepartmentSong,
    importCifraClubSong,
    previewSongsFromPdf,
    importSongsFromPdf,
    getSongPreference,
    getMySongPreferences,
    updateSongPreference,
    reorderScheduleMediaItems,
    setScheduleMediaItemLeader,
    setScheduleMediaItemObservation,
  };
};
