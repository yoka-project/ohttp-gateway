import module from "./app.wasm"
import { serve } from "./worker.mjs"

export default serve(module)
