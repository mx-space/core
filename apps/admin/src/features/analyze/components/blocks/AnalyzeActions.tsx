import {
  useIsFetching,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import {
  Loader2,
  MoreHorizontal,
  RefreshCw,
  Table2,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'

import { deleteAllAnalyzeRecords } from '~/api/analyze'
import { useI18n } from '~/i18n'
import { confirmDialog } from '~/ui/feedback/confirm'
import { DropdownMenu } from '~/ui/overlay/dropdown-menu'
import { Button } from '~/ui/primitives/button'
import { SegmentedControl } from '~/ui/primitives/segmented-control'
import { cn } from '~/utils/cn'

import { analyzeQueryKey } from '../../constants'
import type { TimeRange } from '../../types/analyze'
import { getErrorMessage } from '../../utils/analyze'

export function AnalyzeActions(props: {
  onOpenRecords: () => void
  onRangeChange: (next: TimeRange) => void
  range: TimeRange
}) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const fetchingCount = useIsFetching({ queryKey: analyzeQueryKey })
  const isAnyFetching = fetchingCount > 0

  const deleteMutation = useMutation({
    mutationFn: deleteAllAnalyzeRecords,
    onError: (error: unknown) => {
      toast.error(getErrorMessage(error, t('analyze.delete.failed')))
    },
    onSuccess: async () => {
      toast.success(t('analyze.delete.success'))
      await queryClient.invalidateQueries({ queryKey: analyzeQueryKey })
    },
  })

  const confirmClear = async () => {
    const ok = await confirmDialog({
      description: t('analyze.confirm.clearAll'),
      destructive: true,
      requireText: 'clear',
      title: t('analyze.action.clear'),
    })
    if (ok) deleteMutation.mutate()
  }

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: analyzeQueryKey })
  }

  return (
    <div className="flex items-center gap-2">
      <SegmentedControl
        aria-label={t('analyze.trend.title')}
        onValueChange={props.onRangeChange}
        options={[
          { label: t('analyze.timeRange.today'), value: 'today' },
          { label: t('analyze.timeRange.week'), value: '7d' },
          { label: t('analyze.timeRange.month'), value: '30d' },
        ]}
        value={props.range}
      />
      {/* On phones the three actions collapse into a menu beside the range control. */}
      <div className="flex items-center gap-2 phone:hidden">
        <Button
          className="text-xs"
          onClick={props.onOpenRecords}
          type="button"
          variant="subtle"
        >
          <Table2 aria-hidden="true" className="size-3.5" />
          {t('analyze.records.title')}
        </Button>
        <Button
          className="text-xs"
          disabled={isAnyFetching}
          onClick={refresh}
          type="button"
          variant="subtle"
        >
          <RefreshCw
            aria-hidden="true"
            className={cn('size-3.5', isAnyFetching && 'animate-spin')}
          />
          {t('analyze.action.refresh')}
        </Button>
        <Button
          className="border-danger/30 text-xs text-danger hover:bg-danger-soft"
          disabled={deleteMutation.isPending}
          onClick={() => void confirmClear()}
          type="button"
          variant="subtle"
        >
          {deleteMutation.isPending ? (
            <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
          ) : (
            <Trash2 aria-hidden="true" className="size-3.5" />
          )}
          {t('analyze.action.clear')}
        </Button>
      </div>
      <div className="hidden phone:block">
        <DropdownMenu>
          <DropdownMenu.Trigger
            render={
              <Button
                aria-label={t('common.moreActions')}
                iconOnly
                title={t('common.moreActions')}
                type="button"
                variant="secondary"
              />
            }
          >
            <MoreHorizontal aria-hidden="true" className="size-3.5" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            <DropdownMenu.Item onClick={props.onOpenRecords}>
              <Table2 aria-hidden="true" className="size-4" />
              {t('analyze.records.title')}
            </DropdownMenu.Item>
            <DropdownMenu.Item disabled={isAnyFetching} onClick={refresh}>
              <RefreshCw aria-hidden="true" className="size-4" />
              {t('analyze.action.refresh')}
            </DropdownMenu.Item>
            <DropdownMenu.Separator />
            <DropdownMenu.Item
              danger
              disabled={deleteMutation.isPending}
              onClick={() => void confirmClear()}
            >
              <Trash2 aria-hidden="true" className="size-4" />
              {t('analyze.action.clear')}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu>
      </div>
    </div>
  )
}
