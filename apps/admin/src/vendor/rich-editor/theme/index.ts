import './yohaku-prose.css'

/**
 * Class names that dress a rich editor surface like a Yohaku article.
 * Notes use Yohaku's serif body; everything else uses its sans.
 */
export function yohakuProseClassName(variant: 'article' | 'note'): string {
  return variant === 'note' ? 'yohaku-prose yohaku-prose--note' : 'yohaku-prose'
}
