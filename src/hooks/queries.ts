'use client'
// TanStack Query hooks: cached, deduplicated, background-refreshed data with
// optimistic updates so every click feels instant.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  appointmentsApi,
  chatApi,
  dashboardApi,
  doctorsApi,
  documentsApi,
  notificationsApi,
  patientsApi,
  schedulesApi,
  staffInboxApi,
  staffNotificationsApi,
  type AppointmentView,
  type BookInput,
  type DoctorInput,
} from '@/lib/api/services'
import { useSession } from '@/lib/auth/session'
import { quietFor, useLivePoll } from '@/lib/realtime/store'
import type { Doctor, HandoffPriority, HandoffStatus, Message, Notification, ScheduleWindow, StaffNotification, TimeOff } from '@/types'

export const qk = {
  doctors: ['doctors'] as const,
  slots: (doctorId: string, date: string, ignore?: string) => ['slots', doctorId, date, ignore ?? ''] as const,
  availability: (doctorId: string) => ['availability', doctorId] as const,
  nextAvailable: (doctorId: string) => ['next-available', doctorId] as const,
  myAppointments: ['appointments', 'me'] as const,
  appointment: (id: string) => ['appointments', 'one', id] as const,
  allAppointments: ['appointments', 'all'] as const,
  me: ['patient', 'me'] as const,
  notifications: ['notifications'] as const,
  staffNotifications: ['staff-notifications'] as const,
  conversations: ['conversations', 'me'] as const,
  messages: (id: string) => ['messages', id] as const,
  fastPrompts: ['chat', 'fast-prompts'] as const,
  inbox: ['inbox'] as const,
  handoffs: ['handoffs'] as const,
  handoffNotes: (id: string) => ['handoff-notes', id] as const,
  staff: ['staff'] as const,
  patients: ['patients'] as const,
  patient: (id: string) => ['patients', id] as const,
  schedule: (doctorId: string) => ['schedule', doctorId] as const,
  hours: (doctorId: string) => ['hours', doctorId] as const,
  documents: ['documents'] as const,
  overview: ['overview'] as const,
  audit: ['audit'] as const,
  system: ['system'] as const,
}

const onError = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Something went wrong')
const useAuthed = () => useSession(s => !!s.session && s.hydrated)

// ---------- public / shared
export const useDoctors = (initialData?: Doctor[]) =>
  useQuery({ queryKey: qk.doctors, queryFn: doctorsApi.list, staleTime: 5 * 60_000, initialData, initialDataUpdatedAt: initialData ? 0 : undefined })
export const useDoctorHours = (doctorId: string, initialData?: ScheduleWindow[]) =>
  useQuery({ queryKey: qk.hours(doctorId), queryFn: () => doctorsApi.hours(doctorId), staleTime: 60_000, initialData, initialDataUpdatedAt: initialData ? 0 : undefined })
export const useSlots = (doctorId?: string, date?: string, ignore?: string) =>
  useQuery({
    queryKey: qk.slots(doctorId ?? '', date ?? '', ignore),
    queryFn: () => doctorsApi.slots(doctorId!, date!, ignore),
    enabled: !!doctorId && !!date,
    staleTime: 20_000,
  })
export const useAvailability = (doctorId?: string) =>
  useQuery({ queryKey: qk.availability(doctorId ?? ''), queryFn: () => doctorsApi.availabilitySummary(doctorId!), enabled: !!doctorId, staleTime: 30_000 })
export const useNextAvailable = (doctorId: string) =>
  useQuery({ queryKey: qk.nextAvailable(doctorId), queryFn: () => doctorsApi.nextAvailable(doctorId), staleTime: 60_000 })

// ---------- patient
export const useMyAppointments = () => useQuery({ queryKey: qk.myAppointments, queryFn: appointmentsApi.mine, enabled: useAuthed() })
export const useAppointment = (id: string) => useQuery({ queryKey: qk.appointment(id), queryFn: () => appointmentsApi.get(id), enabled: useAuthed() })
export const useMe = () => useQuery({ queryKey: qk.me, queryFn: patientsApi.me, enabled: useAuthed() })
// Live updates arrive over Realtime (see components/realtime). Polling only runs while that connection is down.
export const useNotifications = () => useQuery({ queryKey: qk.notifications, queryFn: notificationsApi.mine, enabled: useAuthed(), refetchInterval: useLivePoll(30_000) })

function invalidateAppointments(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['appointments'] })
  qc.invalidateQueries({ queryKey: ['slots'] })
  qc.invalidateQueries({ queryKey: ['availability'] })
  qc.invalidateQueries({ queryKey: ['next-available'] })
  qc.invalidateQueries({ queryKey: qk.notifications })
  qc.invalidateQueries({ queryKey: qk.overview })
}

export function useBook() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: BookInput) => appointmentsApi.book(input),
    onMutate: () => quietFor('booking'),
    onSuccess: appt => {
      qc.setQueryData(qk.appointment(appt.id), appt)
      invalidateAppointments(qc)
    },
    onError: (e, input) => {
      onError(e)
      qc.invalidateQueries({ queryKey: ['slots', input.doctorId] })
    },
  })
}

export function useCancel() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => appointmentsApi.cancel(id),
    onMutate: async id => {
      quietFor('cancellation')
      await qc.cancelQueries({ queryKey: qk.myAppointments })
      const prev = qc.getQueryData<AppointmentView[]>(qk.myAppointments)
      qc.setQueryData<AppointmentView[]>(qk.myAppointments, list => list?.map(a => (a.id === id ? { ...a, status: 'cancelled' } : a)))
      return { prev }
    },
    onError: (e, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.myAppointments, ctx.prev)
      onError(e)
    },
    onSuccess: () => toast.success('Appointment cancelled'),
    onSettled: () => invalidateAppointments(qc),
  })
}

export function useReschedule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, startsAt }: { id: string; startsAt: string }) => appointmentsApi.reschedule(id, startsAt),
    onMutate: () => quietFor('reschedule'),
    onSuccess: () => toast.success('Appointment rescheduled'),
    onError,
    onSettled: () => invalidateAppointments(qc),
  })
}

export function useSetStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'completed' | 'no_show' }) => appointmentsApi.setStatus(id, status),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: qk.allAppointments })
      const prev = qc.getQueryData<AppointmentView[]>(qk.allAppointments)
      qc.setQueryData<AppointmentView[]>(qk.allAppointments, l => l?.map(a => (a.id === id ? { ...a, status } : a)))
      return { prev }
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.allAppointments, ctx.prev)
      onError(e)
    },
    onSuccess: (_d, v) => toast.success(v.status === 'completed' ? 'Marked as completed' : 'Marked as no-show'),
    onSettled: () => invalidateAppointments(qc),
  })
}

export function useUpdateMe() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: patientsApi.updateMe,
    onSuccess: p => {
      qc.setQueryData(qk.me, p)
      toast.success('Profile saved')
    },
    onError,
  })
}

export function useMarkRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (ids: string[] | 'all') => notificationsApi.markRead(ids),
    onMutate: ids => {
      qc.setQueryData<Notification[]>(qk.notifications, l => l?.map(n => (ids === 'all' || ids.includes(n.id) ? { ...n, read: true } : n)))
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.notifications }),
  })
}

// ---------- chat
const ts = (m: Message) => new Date(m.createdAt).getTime()
const sortMessages = (list: Message[]) => list.slice().sort((a, b) => ts(a) - ts(b))

/** Adds messages to a cached thread, skipping ones already there (live events and HTTP replies overlap). */
export function mergeMessages(old: Message[] | undefined, incoming: Message[]): Message[] {
  const seen = new Set((old ?? []).map(m => m.id))
  const add = incoming.filter(m => !seen.has(m.id)).map(m => ({ ...m, createdAt: new Date(m.createdAt).toISOString() }))
  if (!add.length) return old ?? []
  // The stored copy replaces its optimistic placeholder ("tmp-" id).
  const kept = (old ?? []).filter(o => !(isOptimistic(o) && add.some(a => a.senderType === o.senderType && a.content === o.content)))
  return sortMessages([...kept, ...add])
}
export const isOptimistic = (m: Message) => m.id.startsWith('tmp-')

export const useConversations = () => useQuery({ queryKey: qk.conversations, queryFn: chatApi.conversations, enabled: useAuthed() })
export const useFastPrompts = () => useQuery({ queryKey: qk.fastPrompts, queryFn: chatApi.fastPrompts, staleTime: 5 * 60_000 })
export const useMessages = (id?: string | null, poll = false) =>
  useQuery({
    queryKey: qk.messages(id ?? ''),
    queryFn: () => chatApi.messages(id!),
    enabled: useAuthed() && !!id,
    refetchInterval: poll ? 5_000 : false,
    select: sortMessages,
  })

// ---------- staff
export const useAllAppointments = () => useQuery({ queryKey: qk.allAppointments, queryFn: appointmentsApi.all, enabled: useAuthed() })
export const usePatients = () => useQuery({ queryKey: qk.patients, queryFn: patientsApi.list, enabled: useAuthed() })
export const usePatient = (id?: string | null) => useQuery({ queryKey: qk.patient(id ?? ''), queryFn: () => patientsApi.get(id!), enabled: useAuthed() && !!id })
export const useInbox = (enabled = true) => useQuery({ queryKey: qk.inbox, queryFn: staffInboxApi.conversations, enabled: useAuthed() && enabled, refetchInterval: useLivePoll(15_000) })
export const useHandoffs = (enabled = true) => useQuery({ queryKey: qk.handoffs, queryFn: staffInboxApi.handoffs, enabled: useAuthed() && enabled, refetchInterval: useLivePoll(15_000) })
export const useStaffNotifications = () =>
  useQuery({ queryKey: qk.staffNotifications, queryFn: staffNotificationsApi.mine, enabled: useSession(s => s.session?.kind === 'staff' && s.hydrated), refetchInterval: useLivePoll(60_000) })

export function useMarkStaffRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (ids: string[] | 'all') => staffNotificationsApi.markRead(ids),
    onMutate: ids => {
      qc.setQueryData<StaffNotification[]>(qk.staffNotifications, l => l?.map(n => (ids === 'all' || ids.includes(n.id) ? { ...n, read: true } : n)))
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.staffNotifications }),
  })
}
export const useHandoffNotes = (id?: string | null) => useQuery({ queryKey: qk.handoffNotes(id ?? ''), queryFn: () => staffInboxApi.notes(id!), enabled: !!id })
export const useStaff = () => useQuery({ queryKey: qk.staff, queryFn: staffInboxApi.staff, enabled: useAuthed(), staleTime: 10 * 60_000 })
export const useSchedule = (doctorId?: string) => useQuery({ queryKey: qk.schedule(doctorId ?? ''), queryFn: () => schedulesApi.get(doctorId!), enabled: useAuthed() && !!doctorId })
export const useDocuments = () => useQuery({ queryKey: qk.documents, queryFn: documentsApi.list, enabled: useAuthed() })
export const useOverview = () => useQuery({ queryKey: qk.overview, queryFn: dashboardApi.overview, enabled: useAuthed() })
export const useAudit = () => useQuery({ queryKey: qk.audit, queryFn: dashboardApi.audit, enabled: useAuthed() })
export const useSystemEvents = () => useQuery({ queryKey: qk.system, queryFn: dashboardApi.systemEvents, enabled: useAuthed() })

export function useStaffReply() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ conversationId, content }: { conversationId: string; content: string }) => staffInboxApi.reply(conversationId, content),
    // Show the reply at once; the stored message replaces it when it arrives.
    onMutate: ({ conversationId, content }) => {
      const s = useSession.getState().session
      const temp: Message = { id: `tmp-${Date.now()}`, conversationId, senderType: 'staff', senderName: s?.name, content: content.trim(), createdAt: new Date().toISOString() }
      qc.setQueryData<Message[]>(qk.messages(conversationId), old => [...(old ?? []), temp])
      return { tempId: temp.id }
    },
    onError: (e, v, ctx) => {
      qc.setQueryData<Message[]>(qk.messages(v.conversationId), old => old?.filter(m => m.id !== ctx?.tempId))
      onError(e)
    },
    onSuccess: (_d, v) => {
      // The refetch swaps the placeholder for the stored message.
      qc.invalidateQueries({ queryKey: qk.messages(v.conversationId) })
      qc.invalidateQueries({ queryKey: qk.inbox })
      qc.invalidateQueries({ queryKey: qk.handoffs })
    },
  })
}

export function useUpdateHandoff() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { status?: HandoffStatus; assignedStaffId?: string; priority?: HandoffPriority } }) =>
      staffInboxApi.updateHandoff(id, patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.handoffs })
      qc.invalidateQueries({ queryKey: qk.inbox })
      qc.invalidateQueries({ queryKey: qk.overview })
    },
    onError,
  })
}

export function useResolveConversation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: staffInboxApi.resolveConversation,
    onSuccess: () => {
      toast.success('Conversation resolved')
      qc.invalidateQueries({ queryKey: qk.inbox })
      qc.invalidateQueries({ queryKey: qk.handoffs })
    },
    onError,
  })
}

export function useSaveWindows() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { doctorId: string; windows: ScheduleWindow[]; cancelIds: string[] }) =>
      schedulesApi.saveWindows(v.doctorId, v.windows, { cancelIds: v.cancelIds }),
    onSuccess: (_d, v) => {
      toast.success('Schedule saved')
      qc.invalidateQueries({ queryKey: qk.schedule(v.doctorId) })
      qc.invalidateQueries({ queryKey: qk.hours(v.doctorId) })
      qc.invalidateQueries({ queryKey: qk.audit })
      invalidateAppointments(qc)
    },
    onError,
  })
}

export function useAddTimeOff() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { timeOff: Omit<TimeOff, 'id'>; cancelIds: string[] }) => schedulesApi.addTimeOff(v.timeOff, { cancelIds: v.cancelIds }),
    onSuccess: () => {
      toast.success('Time off added')
      qc.invalidateQueries({ queryKey: ['schedule'] })
      qc.invalidateQueries({ queryKey: qk.audit })
      invalidateAppointments(qc)
    },
    onError,
  })
}

export function useDeleteTimeOff() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: schedulesApi.deleteTimeOff,
    onSuccess: () => {
      toast.success('Time off removed')
      qc.invalidateQueries({ queryKey: ['schedule'] })
      qc.invalidateQueries({ queryKey: ['slots'] })
      qc.invalidateQueries({ queryKey: qk.audit })
    },
    onError,
  })
}

export function useUpdateDoctor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; patch: { active?: boolean; appointmentDuration?: number; calendarConnected?: boolean } }) =>
      doctorsApi.update(v.id, v.patch),
    onSuccess: () => {
      toast.success('Doctor updated')
      qc.invalidateQueries({ queryKey: qk.doctors })
      qc.invalidateQueries({ queryKey: ['slots'] })
    },
    onError,
  })
}

export function useDocumentActions() {
  const qc = useQueryClient()
  const done = () => qc.invalidateQueries({ queryKey: qk.documents })
  return {
    upload: useMutation({ mutationFn: documentsApi.upload, onSuccess: d => { toast.success(`${d.name} uploaded`); done() }, onError }),
    remove: useMutation({ mutationFn: documentsApi.remove, onSuccess: () => { toast.success('Document deleted'); done() }, onError }),
    reindex: useMutation({ mutationFn: documentsApi.reindex, onSuccess: () => { toast.success('Re-indexing queued'); done() }, onError }),
  }
}

export function useSaveDoctor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id?: string; input: DoctorInput }) => (v.id ? doctorsApi.edit(v.id, v.input) : doctorsApi.create(v.input)),
    onSuccess: (_d, v) => {
      toast.success(v.id ? 'Doctor profile saved' : 'Doctor added')
      qc.invalidateQueries({ queryKey: qk.doctors })
      qc.invalidateQueries({ queryKey: ['appointments'] })
    },
    onError,
  })
}
