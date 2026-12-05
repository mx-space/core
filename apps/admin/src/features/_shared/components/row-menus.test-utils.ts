import { act } from 'react'

function readMenu(menu: Element) {
  return Array.from(
    menu.querySelectorAll(
      '[role="menuitem"], [role="menuitemcheckbox"], [role="separator"]',
    ),
  ).map((node) =>
    node.getAttribute('role') === 'separator'
      ? '---'
      : `${node.textContent?.trim()}${node.hasAttribute('data-danger') ? ' (danger)' : ''}`,
  )
}

export function captureRowMenus(container: HTMLElement) {
  const trigger = container.querySelector<HTMLButtonElement>(
    'button[aria-label="更多操作"]',
  )!
  act(() => trigger.click())
  const dropdownItems = readMenu(document.querySelector('[role="menu"]')!)
  act(() => trigger.click())

  act(() => {
    container
      .querySelector('article')!
      .dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      )
  })
  const contextItems = readMenu(
    Array.from(document.querySelectorAll('[role="menu"]')).at(-1)!,
  )

  return { contextItems, dropdownItems }
}
