// Re-mounts on navigation: a quick CSS-only entrance so page changes feel smooth
// without delaying content.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>
}
