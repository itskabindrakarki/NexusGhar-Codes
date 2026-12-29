// Always build the production React runtime, regardless of the local API environment.
process.env.NODE_ENV = 'production'
const { build } = await import('vite')
await build({ root: 'client', mode: 'production' })
