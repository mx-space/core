export const toggleOrderedValue = (
  current: string[],
  value: string,
  checked: boolean,
) => {
  const rest = current.filter((item) => item !== value)
  return checked ? [...rest, value] : rest
}
