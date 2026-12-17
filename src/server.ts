/**
 * Local entry point: `npm run dev` listens on PORT (default 4010) with the development key resolver.
 */
import { createApp } from "./app.ts";

const port = Number(process.env.PORT ?? 4010);
createApp().listen(port, () => console.log(`labelwick-api listening on http://localhost:${port}`));
