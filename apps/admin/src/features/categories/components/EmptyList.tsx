export function EmptyList(props: { label: string }) {
  return (
    <div className="border-b border-border px-4 py-8 text-center text-sm text-fg-subtle">
      <p>{props.label}</p>
    </div>
  )
}
