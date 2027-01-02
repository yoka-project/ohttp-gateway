export type Setting = (name: string) => string | undefined

export interface Platform {
  fetch: (request: Request) => Promise<Response>
  allow: (key: string) => boolean | Promise<boolean>
}
