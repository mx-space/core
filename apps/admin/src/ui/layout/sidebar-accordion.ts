interface AccordionSection<T> {
  items: T[]
  titleKey?: string
}

export function getSectionKey<T>(section: AccordionSection<T>, index: number) {
  return section.titleKey ?? `section-${index}`
}

export function findActiveSectionKey<T>(
  sections: AccordionSection<T>[],
  isActive: (item: T) => boolean,
): string | null {
  const index = sections.findIndex((section) => section.items.some(isActive))
  return index === -1 ? null : getSectionKey(sections[index], index)
}

export function isSectionOpen<T>(
  section: AccordionSection<T>,
  index: number,
  openKey: string | null,
) {
  return !section.titleKey || getSectionKey(section, index) === openKey
}

export function toggleSection(openKey: string | null, key: string) {
  return openKey === key ? null : key
}
