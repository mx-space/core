import { Readable } from 'node:stream'

import {
  BadRequestException,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common'
import type { NodeRequest } from '@nestjs/platform-node'
import busboy from 'busboy'

export interface StreamingUpload {
  fieldname: string
  filename: string
  encoding: string
  mimetype: string
  file: Readable & { truncated: boolean }
}

@Injectable()
export class UploadService {
  public async getAndValidMultipartField(
    req: NodeRequest,

    options?: {
      maxFileSize?: number
    },
  ): Promise<StreamingUpload> {
    return new Promise((resolve, reject) => {
      let parser: ReturnType<typeof busboy>
      try {
        parser = busboy({
          headers: req.headers,
          defParamCharset: 'utf8',
          // Busboy marks equality as truncated; the API limit is inclusive.
          limits: {
            fieldNameSize: 100,
            files: 1,
            fileSize: (options?.maxFileSize ?? 6 * 1024 * 1024) + 1,
            parts: 1000,
          },
        })
      } catch {
        reject(new BadRequestException('Only file uploads are accepted!'))
        return
      }

      let output: StreamingUpload['file'] | undefined
      let input: Readable | undefined
      let failed: Error | undefined
      let finish!: () => void
      let failCompletion!: (error: Error) => void
      const completed = new Promise<void>((resolve, reject) => {
        finish = resolve
        failCompletion = reject
      })
      // A limit/parse error can arrive before the caller starts reading.
      void completed.catch(() => {})
      const fail = (error: Error) => {
        if (failed) return
        failed = error
        failCompletion(error)
        reject(error)
        output?.destroy(error)
        req.unpipe(parser)
        // Busboy still updates its active file after emitting limit events.
        // Destroy only after that parser callback has returned.
        queueMicrotask(() => {
          input?.destroy()
          parser.destroy()
        })
        if (!req.destroyed) req.resume()
      }
      const aborted = () => fail(new BadRequestException('Upload aborted'))
      req.once('aborted', aborted)
      parser.once('error', (error) =>
        fail(
          new BadRequestException(
            error instanceof Error
              ? error.message
              : 'Invalid multipart payload',
          ),
        ),
      )
      parser.once('filesLimit', () =>
        fail(new BadRequestException('Only one file is accepted!')),
      )
      parser.once('partsLimit', () =>
        fail(new BadRequestException('Too many multipart parts')),
      )
      parser.on('field', (_name, _value, info) => {
        if (info.nameTruncated || info.valueTruncated)
          fail(
            new BadRequestException('Multipart field exceeds the allowed size'),
          )
      })
      parser.once('file', (fieldname, file, info) => {
        input = file
        if (fieldname !== 'file' || Buffer.byteLength(fieldname) > 100) {
          file.resume()
          fail(new BadRequestException('The field name must be "file"'))
          return
        }
        output = Object.assign(
          Readable.from(
            (async function* () {
              for await (const chunk of file) yield chunk
              // Do not signal end until the entire multipart form is validated.
              // A second file or malformed footer must fail even after file bytes.
              await completed
            })(),
            { objectMode: false },
          ),
          { truncated: false },
        )
        output.on('error', () => {})
        output.once('close', () => {
          if (!output?.readableEnded && !failed) aborted()
        })
        file.once('limit', () => {
          if (output) output.truncated = true
          fail(new PayloadTooLargeException('File exceeds the allowed size'))
        })
        file.once('error', fail)
        resolve({
          fieldname,
          filename: info.filename ?? '',
          encoding: info.encoding,
          mimetype: info.mimeType,
          file: output,
        })
      })
      parser.once('close', () => {
        req.off('aborted', aborted)
        if (!output && !failed)
          fail(new BadRequestException('Only file uploads are accepted!'))
        if (!failed) finish()
      })
      req.pipe(parser)
    })
  }
}
