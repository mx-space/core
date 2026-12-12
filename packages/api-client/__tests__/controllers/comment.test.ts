import camelcaseKeys from 'camelcase-keys'

import { mockRequestInstance } from '~/__tests__/helpers/instance'
import { axiosAdaptor } from '~/adaptors/axios'
import { mockResponse } from '~/__tests__/helpers/response'
import { CommentController } from '~/controllers/comment'

describe('test note client', () => {
  const client = mockRequestInstance(CommentController)

  test('get comment by id', async () => {
    mockResponse('/comments/11111', {
      ref_type: 'Page',
      state: 1,
      root_comment_id: null,
      parent_comment_id: null,
      reply_count: 0,
      id: '6188b80b6290547080c9e1f3',
      author: 'yss',
      text: '做的框架模板不错。(•౪• ) ',
      url: 'https://gitee.com/kmyss/',
      ref: '5e0318319332d06503619337',
      created: '2021-11-08T05:39:23.010Z',
      avatar:
        'https://sdn.geekzu.org/avatar/8675fa376c044b0d93a23374549c4248?d=retro',
    })

    const data = await client.comment.getById('11111')
    expect(data.parentCommentId).toBeNull()
    expect(data.text).toBeDefined()
  })

  test('get comment by ref id', async () => {
    const comments = [
      {
        ref_type: 'Page',
        state: 1,
        root_comment_id: null,
        parent_comment_id: null,
        reply_count: 1,
        id: '6188b80b6290547080c9e1f3',
        author: 'yss',
        text: '做的框架模板不错。(•౪• ) ',
        url: 'https://gitee.com/kmyss/',
        ref: '5e0318319332d06503619337',
        created: '2021-11-08T05:39:23.010Z',
        replies: [
          {
            id: 'reply-1',
            root_comment_id: '6188b80b6290547080c9e1f3',
            parent_comment_id: '6188b80b6290547080c9e1f3',
            text: 'reply',
            author: 'guest',
            created: '2021-11-09T05:39:23.010Z',
          },
        ],
        reply_window: {
          total: 1,
          returned: 1,
          threshold: 20,
          has_hidden: false,
          hidden_count: 0,
        },
        avatar:
          'https://sdn.geekzu.org/avatar/8675fa376c044b0d93a23374549c4248?d=retro',
      },
    ]
    mockResponse(
      '/comments/ref/5e0318319332d06503619337',
      {
        data: comments,
        pagination: {
          total: 23,
          current_page: 1,
          total_page: 3,
          size: 10,
          has_next_page: true,
          has_prev_page: false,
        },
      },
      'get',
    )

    const data = await client.comment.getByRefId('5e0318319332d06503619337')

    expect(data.data).toEqual(camelcaseKeys(comments, { deep: true }))
    expect(data.pagination.total).toEqual(23)
    expect(data.pagination.hasNextPage).toEqual(true)
  })

  it('should comment successfully', async () => {
    mockResponse(
      '/comments/guest/1',
      {
        id: '1',
        text: 'bar',
      },
      'post',
    )

    const data = await client.comment.guestComment('1', {
      author: 'foo',
      text: 'bar',
      mail: 'xx@aa.com',
    })

    expect(data).toEqual({
      id: '1',
      text: 'bar',
    })
  })

  it('should reply comment successfully', async () => {
    mockResponse(
      '/comments/guest/reply/1',
      {
        id: '1',
        text: 'bar',
      },
      'post',
    )

    const data = await client.comment.guestReply('1', {
      author: 'f',
      text: 'bar',
      mail: 'a@q.com',
    })

    expect(data).toEqual({ id: '1', text: 'bar' })
  })

  it('sends the captcha token as a header for guest comments and replies', async () => {
    mockResponse('/comments/guest/1', { id: '1' }, 'post')
    await client.comment.guestComment(
      '1',
      { author: 'foo', text: 'bar', mail: 'xx@aa.com' },
      { captchaToken: 'token' },
    )
    mockResponse('/comments/guest/reply/1', { id: '1' }, 'post')
    await client.comment.guestReply(
      '1',
      { author: 'foo', text: 'bar', mail: 'xx@aa.com' },
      { captchaToken: 'token-2' },
    )

    const [comment, reply] = vi.mocked(axiosAdaptor.post).mock.calls.slice(-2)
    expect(comment[0]).toContain('/comments/guest/1')
    expect(comment[1]).toMatchObject({ headers: { 'x-captcha-token': 'token' } })
    expect(reply[0]).toContain('/comments/guest/reply/1')
    expect(reply[1]).toMatchObject({ headers: { 'x-captcha-token': 'token-2' } })
  })

  it('should comment as reader successfully', async () => {
    mockResponse(
      '/comments/reader/1',
      {
        id: '1',
        text: 'bar',
      },
      'post',
    )

    const data = await client.comment.readerComment('1', {
      text: 'bar',
    })

    expect(data).toEqual({ id: '1', text: 'bar' })
  })

  it('should reply as reader successfully', async () => {
    mockResponse(
      '/comments/reader/reply/1',
      {
        id: '1',
        text: 'bar',
      },
      'post',
    )

    const data = await client.comment.readerReply('1', {
      text: 'bar',
    })

    expect(data).toEqual({ id: '1', text: 'bar' })
  })
})
