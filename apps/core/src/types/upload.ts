/** File shape consumed by buffered upload services, independent of Multer. */
export interface BufferedUpload {
  fieldname: string
  originalname: string
  encoding: string
  mimetype: string
  size: number
  buffer?: Buffer
  destination?: string
  filename?: string
  path?: string
}
