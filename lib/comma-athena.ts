type AthenaCommandOptions = {
  dongleId: string;
  jwt: string;
  method: string;
  params?: Record<string, unknown>;
};

type AthenaCommandResult =
  | { success: true; result: unknown }
  | { success: false; error: string };

export async function sendAthenaCommand({
  dongleId,
  jwt,
  method,
  params,
}: AthenaCommandOptions): Promise<AthenaCommandResult> {
  const response = await fetch(`https://athena.comma.ai/${encodeURIComponent(dongleId)}`, {
    method: "POST",
    headers: {
      Authorization: `JWT ${jwt}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 0,
      method,
      ...(params ? { params } : {}),
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });

  const responseText = await response.text();
  if (!response.ok) {
    return {
      success: false,
      error: `Athena HTTP ${response.status}: ${responseText.slice(0, 300)}`,
    };
  }

  let rpcResponse: {
    error?: { message?: string; code?: number };
    result?: unknown;
  };
  try {
    rpcResponse = JSON.parse(responseText) as typeof rpcResponse;
  } catch {
    return { success: false, error: "Invalid JSON response from Athena." };
  }

  if (!rpcResponse || typeof rpcResponse !== "object" || Array.isArray(rpcResponse)) {
    return { success: false, error: "Invalid response from Athena." };
  }

  if (rpcResponse.error) {
    return {
      success: false,
      error: rpcResponse.error.message || "Athena RPC failed.",
    };
  }

  const result = rpcResponse.result;
  if (
    result &&
    typeof result === "object" &&
    "success" in result &&
    (result.success === 0 || result.success === false)
  ) {
    return {
      success: false,
      error:
        "error" in result && typeof result.error === "string"
          ? result.error
          : "The device rejected the command.",
    };
  }

  return { success: true, result };
}
