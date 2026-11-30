'use client'
import { useRef, useState } from 'react'
import { FileText, FlaskConical, RefreshCw, Trash2, UploadCloud } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardBody, EmptyState, ErrorState, Skeleton } from '@/components/ui/primitives'
import { Dialog, DialogClose, DialogContent } from '@/components/ui/overlay'
import { NoAccess, PageHeader } from '@/components/staff/staff-shell'
import { DocStatusBadge } from '@/components/shared/status'
import { useDocumentActions, useDocuments } from '@/hooks/queries'
import { can, useSession } from '@/lib/auth/session'
import { fmt } from '@/lib/time'
import { cn, formatBytes } from '@/lib/utils'
import type { KnowledgeDocument } from '@/types'

export default function KnowledgeBasePage() {
  const role = useSession(s => (s.session?.kind === 'staff' ? s.session.role : null))
  const { data, isLoading, isError, refetch } = useDocuments()
  const { upload, remove, reindex } = useDocumentActions()
  const input = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [toDelete, setToDelete] = useState<KnowledgeDocument | null>(null)

  if (role && !can.manageDocuments(role)) return <NoAccess />
  const files = (list: FileList | null) => list && Array.from(list).forEach(f => upload.mutate(f))

  return (
    <div>
      <PageHeader title="Knowledge base" description="Clinic documents the AI receptionist answers from. Only PDFs you upload here are used." />
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <label
            onDragOver={e => (e.preventDefault(), setDrag(true))}
            onDragLeave={() => setDrag(false)}
            onDrop={e => {
              e.preventDefault()
              setDrag(false)
              files(e.dataTransfer.files)
            }}
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition',
              drag ? 'border-brand-500 bg-brand-50' : 'border-ink-200 bg-white hover:border-brand-300',
            )}
          >
            <UploadCloud className={cn('size-8 transition', drag ? 'text-brand-600' : 'text-ink-400')} />
            <p className="mt-3 font-semibold text-ink-900">{upload.isPending ? 'Uploading…' : 'Drop PDFs here or click to upload'}</p>
            <p className="mt-1 text-sm text-ink-500">Policies, fee lists, insurance panels, prep guides. Up to 20 MB each. Duplicates are detected automatically.</p>
            <input ref={input} type="file" accept="application/pdf" multiple className="sr-only" onChange={e => (files(e.target.files), (e.target.value = ''))} />
          </label>

          <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-ink-200/70">
            {isLoading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14" />
                ))}
              </div>
            ) : isError ? (
              <div className="p-4">
                <ErrorState onRetry={() => refetch()} />
              </div>
            ) : data?.length ? (
              <ul className="divide-y divide-ink-100">
                {data.map(d => (
                  <li key={d.id} className="flex items-start gap-4 p-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                      <FileText className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink-950">{d.name}</p>
                      <p className="text-xs text-ink-500">
                        {formatBytes(d.sizeBytes)}, uploaded {fmt.relative(d.createdAt)}
                      </p>
                      {d.error && <p className="mt-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700">{d.error}</p>}
                    </div>
                    <DocStatusBadge status={d.status} />
                    <div className="flex gap-1">
                      <button
                        onClick={() => reindex.mutate(d.id)}
                        disabled={d.status === 'processing' || d.status === 'pending'}
                        className="rounded-lg p-2 text-ink-400 hover:bg-ink-100 hover:text-ink-900 disabled:opacity-30"
                        aria-label={`Re-index ${d.name}`}
                      >
                        <RefreshCw className="size-4" />
                      </button>
                      <button onClick={() => setToDelete(d)} className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${d.name}`}>
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={<FileText />} title="No documents yet" description="Upload the clinic’s policies and fee list so the AI can answer accurately." />
            )}
          </div>
        </div>
        <Card className="h-fit">
          <CardBody>
            <span className="flex size-10 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
              <FlaskConical className="size-5" />
            </span>
            <p className="mt-3 font-semibold text-ink-950">Retrieval testing</p>
            <p className="mt-1 text-sm text-ink-500">Try a question and inspect which document passages the AI would use, with scores. Available once the AI service is connected.</p>
            <Button variant="secondary" size="sm" className="mt-4" disabled>
              Open test console
            </Button>
          </CardBody>
        </Card>
      </div>

      <Dialog open={!!toDelete} onOpenChange={o => !o && setToDelete(null)}>
        {toDelete && (
          <DialogContent title={`Delete ${toDelete.name}?`} description="The AI will stop using this document. This can’t be undone." size="sm">
            <div className="flex justify-end gap-2">
              <DialogClose asChild>
                <Button variant="secondary">Keep document</Button>
              </DialogClose>
              <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate(toDelete.id, { onSuccess: () => setToDelete(null) })}>
                Delete document
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
