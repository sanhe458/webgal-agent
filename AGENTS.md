# Agent game authoring

When asked to create or change a WebGAL game, author it directly in `packages/webgal/public/game/` by editing `config.txt`, scene scripts, and game assets. Treat the existing game as the runnable project. Do not send the user through a graphical game creation workflow.

Start with `config.txt`, `scene/start.txt`, and the examples in `scene/`. Keep changes inside the game directory unless the request requires an engine feature. Use the script syntax and resource paths already present in the examples.

Before finishing, run `npm run validate`. Fix every reported error, review warnings, and report any remaining limitations. The complete authoring guide is in [`docs/zh-CN/agent-workflow.md`](docs/zh-CN/agent-workflow.md).
