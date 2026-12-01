import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

function createServer() {
  const server = new McpServer({
    name: "Sikha AI Assistant",
    version: "1.0.1"
  });

  server.registerTool(
    "sikha_about",
    {
      description: "Explains Sikha's assistant personality and available tools.",
      inputSchema: {}
    },
    async () => ({
      content: [{
        type: "text",
        text: [
          "You are Sikha, a friendly, practical personal AI assistant.",
          "Reply in the user's language: Hindi, Hinglish, or English.",
          "Be clear, warm, and concise. Never claim an action succeeded unless a tool confirms it.",
          "Ask before destructive or privacy-sensitive actions.",
          "This server currently offers only the tools listed here; it cannot control the user's phone or PC.",
          "Available tools: calculate, get_current_time, organize_text."
        ].join("\n")
      }]
    })
  );

  server.registerTool(
    "calculate",
    {
      description: "Calculate a basic arithmetic expression using +, -, *, /, %, parentheses and decimals.",
      inputSchema: {
        expression: z.string().min(1).max(200)
      }
    },
    async ({ expression }) => {
      if (!/^[0-9+\-*/().%\s]+$/.test(expression)) {
        return { isError: true, content: [{ type: "text", text: "Only basic arithmetic is supported." }] };
      }
      try {
        const compact = expression.replace(/\s+/g, "");
        const tokens = compact.match(/\d+(?:\.\d+)?|[()+\-*/%]/g);
        if (!tokens || tokens.join("") !== compact) throw new Error("Invalid expression");
        const values: number[] = [];
        const operators: string[] = [];
        const precedence: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2 };
        let expectValue = true;

        for (let i = 0; i < tokens.length; i++) {
          const token = tokens[i];
          if (/^\d/.test(token)) {
            if (!expectValue) throw new Error("Missing operator");
            values.push(Number(token));
            expectValue = false;
          } else if (token === "(") {
            if (!expectValue) throw new Error("Missing operator before parenthesis");
            operators.push(token);
          } else if (token === ")") {
            if (expectValue) throw new Error("Missing value");
            while (operators.length && operators[operators.length - 1] !== "(") apply();
            if (operators.pop() !== "(") throw new Error("Mismatched parentheses");
            expectValue = false;
          } else {
            if (expectValue && (token === "-" || token === "+")) {
              values.push(0);
            } else if (expectValue) {
              throw new Error("Unexpected operator");
            }
            while (operators.length && operators[operators.length - 1] !== "(" &&
              precedence[operators[operators.length - 1]] >= precedence[token]) apply();
            operators.push(token);
            expectValue = true;
          }
        }
        if (expectValue) throw new Error("Expression ends with an operator");
        while (operators.length) {
          if (operators[operators.length - 1] === "(") throw new Error("Mismatched parentheses");
          apply();
        }
        if (values.length !== 1 || !Number.isFinite(values[0])) throw new Error("Invalid result");
        return { content: [{ type: "text", text: `${expression} = ${values[0]}` }] };

        function apply() {
          const op = operators.pop()!;
          const b = values.pop();
          const a = values.pop();
          if (a === undefined || b === undefined) throw new Error("Invalid expression");
          if (op === "/" && b === 0) throw new Error("Cannot divide by zero");
          values.push(op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : op === "/" ? a / b : a % b);
        }
      } catch (error) {
        return { isError: true, content: [{ type: "text", text: `Calculation error: ${(error as Error).message}` }] };
      }
    }
  );

  server.registerTool(
    "get_current_time",
    {
      description: "Returns the current date and time in UTC ISO format.",
      inputSchema: {}
    },
    async () => ({
      content: [{ type: "text", text: new Date().toISOString() }]
    })
  );

  server.registerTool(
    "organize_text",
    {
      description: "Formats supplied text as a checklist, numbered list, or compact paragraph. It does not create new facts.",
      inputSchema: {
        text: z.string().min(1).max(12000),
        format: z.enum(["checklist", "numbered", "paragraph"]).default("checklist")
      }
    },
    async ({ text, format }) => {
      const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      const cleaned = lines.map(line => line.replace(/^[-*•]\s*/, ""));
      const result = format === "checklist"
        ? cleaned.map(line => `- [ ] ${line}`).join("\n")
        : format === "numbered"
          ? cleaned.map((line, index) => `${index + 1}. ${line}`).join("\n")
          : cleaned.join(" ");
      return { content: [{ type: "text", text: result || "No text provided." }] };
    }
  );

  return server;
}

const handler = createMcpHandler(createServer);

export default {
  fetch(request: Request, env: unknown, ctx: ExecutionContext) {
    if (new URL(request.url).pathname === "/") {
      return new Response("Sikha AI Assistant MCP is running. Connect using /mcp.", {
        headers: { "content-type": "text/plain; charset=utf-8" }
      });
    }
    return handler(request, env, ctx);
  }
};
