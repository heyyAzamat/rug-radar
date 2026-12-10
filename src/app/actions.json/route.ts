import { ACTION_HEADERS } from "@/lib/actions";

/** Maps website URLs to the Actions API so blink clients can unfurl /token/<mint> links. */
export function GET() {
  return Response.json(
    {
      rules: [
        { pathPattern: "/token/*", apiPath: "/api/actions/token/*" },
        { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
      ],
    },
    { headers: ACTION_HEADERS },
  );
}

export const OPTIONS = () => new Response(null, { headers: ACTION_HEADERS });
