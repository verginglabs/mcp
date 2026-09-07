#!/usr/bin/env node
import { runStdioMcpServer } from "../server.mjs";

await runStdioMcpServer({ paidTools: false });
