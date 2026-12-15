import app from "./index";

const port = Number(process.env.WORKFLOWS_PORT ?? 5001);
app.listen(port, () => console.log(`Inngest workflows listening on ${port}`));
