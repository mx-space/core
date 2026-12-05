import { useMutation } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'

import { createSnippet } from '~/api/snippets'
import { useI18n } from '~/i18n'
import type { SnippetModel } from '~/models/snippet'
import { SnippetType } from '~/models/snippet'

import type { SnippetFileDraft } from '../components/SnippetList'
import { emptySnippet } from '../constants'
import {
  nextUntitledFileBasename,
  normalizeFolderPrefix,
} from '../utils/snippet-tree-paths'
import { getErrorMessage, inferSnippetType } from '../utils/snippets'

interface UseSnippetDraftsArgs {
  invalidateSnippets: () => Promise<void>
  onCreated: (snippet: SnippetModel) => void
  setExpandedPrefixes: Dispatch<SetStateAction<Record<string, boolean>>>
  setSelectedPrefix: (prefix: string) => void
  setStagedPrefixes: Dispatch<SetStateAction<string[]>>
  snippets: SnippetModel[]
}

export function useSnippetDrafts(args: UseSnippetDraftsArgs) {
  const { t } = useI18n()
  const {
    invalidateSnippets,
    onCreated,
    setExpandedPrefixes,
    setSelectedPrefix,
    setStagedPrefixes,
    snippets,
  } = args
  const [fileDraft, setFileDraft] = useState<SnippetFileDraft | null>(null)
  const [folderDraftParent, setFolderDraftParent] = useState<string | null>(
    null,
  )
  const [folderDraftName, setFolderDraftName] = useState('')

  const createMutation = useMutation({
    mutationFn: createSnippet,
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('snippets.toast.createFailed'))),
    onSuccess: async (created) => {
      setFileDraft(null)
      await invalidateSnippets()
      onCreated(created)
    },
  })

  const startInlineCreate = useCallback(
    (prefix: string) => {
      const parentPrefix = normalizeFolderPrefix(prefix)
      setSelectedPrefix(parentPrefix)
      if (parentPrefix) {
        setExpandedPrefixes((state) => ({ ...state, [parentPrefix]: true }))
      }
      const name = nextUntitledFileBasename(parentPrefix, snippets)
      setFileDraft({ parentPrefix, name, type: inferSnippetType(name) })
    },
    [setExpandedPrefixes, setSelectedPrefix, snippets],
  )

  const handleDraftChange = useCallback((name: string) => {
    setFileDraft((current) =>
      current ? { ...current, name, type: inferSnippetType(name) } : current,
    )
  }, [])

  const handleDraftCancel = useCallback(() => {
    setFileDraft(null)
  }, [])

  const handleDraftCommit = useCallback(() => {
    if (!fileDraft) return
    if (createMutation.isPending) return
    const name = fileDraft.name.trim()
    if (!name) {
      setFileDraft(null)
      return
    }
    if (name.includes('/')) {
      toast.error(t('snippets.toast.renameInvalid'))
      return
    }
    const fullPath = `${fileDraft.parentPrefix}${name}`
    if (snippets.some((snippet) => snippet.path === fullPath)) {
      toast.error(t('snippets.toast.renameConflict'))
      return
    }
    const initialRaw =
      fileDraft.type === SnippetType.JSON ||
      fileDraft.type === SnippetType.JSON5
        ? '{}'
        : ''
    createMutation.mutate({
      ...emptySnippet,
      comment: '',
      enable: true,
      path: fullPath,
      private: false,
      raw: initialRaw,
      type: fileDraft.type,
    })
  }, [createMutation, fileDraft, snippets, t])

  const startCreateFolder = useCallback(
    (parentPrefix: string) => {
      const normalizedParent = normalizeFolderPrefix(parentPrefix)
      setSelectedPrefix(normalizedParent)
      setFolderDraftParent(normalizedParent)
      setFolderDraftName('')
    },
    [setSelectedPrefix],
  )

  const cancelCreateFolder = useCallback(() => {
    setFolderDraftParent(null)
    setFolderDraftName('')
  }, [])

  const commitCreateFolder = useCallback(() => {
    if (folderDraftParent === null) return
    const nextPrefix = normalizeFolderPrefix(
      `${folderDraftParent}${folderDraftName}`,
    )
    if (!nextPrefix) return
    setStagedPrefixes((current) =>
      current.includes(nextPrefix) ? current : [...current, nextPrefix],
    )
    setExpandedPrefixes((current) => ({
      ...current,
      [folderDraftParent]: true,
      [nextPrefix]: true,
    }))
    setSelectedPrefix(nextPrefix)
    setFolderDraftParent(null)
    setFolderDraftName('')
  }, [
    folderDraftName,
    folderDraftParent,
    setExpandedPrefixes,
    setSelectedPrefix,
    setStagedPrefixes,
  ])

  return {
    cancelCreateFolder,
    commitCreateFolder,
    fileDraft,
    folderDraftName,
    folderDraftParent,
    handleDraftCancel,
    handleDraftChange,
    handleDraftCommit,
    setFolderDraftName,
    startCreateFolder,
    startInlineCreate,
  }
}
