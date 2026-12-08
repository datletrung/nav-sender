type AthenaCommandOptions = {
  dongleId: string;
  jwt: string;
  method: string;
  params?: Record<string, unknown>;
};

type AthenaCommandResult =
  | { success: true; result: unknown }
  | { success: false; error: string };

type MapboxTokenOptions = {
  dongleId: string;
  jwt: string;
  token: string;
};

export async function validateCommaJwt(
  jwt: string
): Promise<{ success: true } | { success: false; error: string; status: number }> {
  let response: Response;
  try {
    response = await fetch("https://api.comma.ai/v1/me", {
      headers: { Authorization: `JWT ${jwt}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return {
      success: false,
      error: "Could not reach Comma to validate the JWT.",
      status: 502,
    };
  }

  if (!response.ok) {
    return {
      success: false,
      error:
        response.status === 401 || response.status === 403
          ? "Comma rejected this JWT. Check the token and try again."
          : `Could not validate the Comma JWT (HTTP ${response.status}).`,
      status:
        response.status === 401 || response.status === 403
          ? 400
          : 502,
    };
  }
  return { success: true };
}

export async function setMapboxToken({
  dongleId,
  jwt,
  token,
}: MapboxTokenOptions): Promise<AthenaCommandResult> {
  return sendAthenaCommand({
    dongleId,
    jwt,
    method: "setMapboxToken",
    params: { token },
  });
}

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

  let rpcResponse: unknown;
  try {
    rpcResponse = JSON.parse(responseText);
  } catch {
    return { success: false, error: "Invalid JSON response from Athena." };
  }

  if (!rpcResponse || typeof rpcResponse !== "object" || Array.isArray(rpcResponse)) {
    return { success: false, error: "Invalid response from Athena." };
  }

  const rpc = rpcResponse as Record<string, unknown>;
  if (rpc.error) {
    const rpcError = rpc.error;
    return {
      success: false,
      error:
        rpcError &&
        typeof rpcError === "object" &&
        "message" in rpcError &&
        typeof rpcError.message === "string"
          ? rpcError.message
          : "Athena RPC failed.",
    };
  }

  const result = rpc.result;
  if (typeof result === "string") {
    if (result.toLowerCase().includes("queued")) {
      return {
        success: false,
        error: "The device is offline; the command was queued but not delivered.",
      };
    }
    return {
      success: false,
      error: result || "The device did not accept the command.",
    };
  }

  if (!result || typeof result !== "object" || Array.isArray(result)) {
    return { success: false, error: "Invalid command result from Athena." };
  }

  const commandResult = result as Record<string, unknown>;
  if (commandResult.success === true || commandResult.success === 1) {
    return { success: true, result };
  }

  const deviceError = commandResult.error;
  if (typeof deviceError === "string" && deviceError) {
    return {
      success: false,
      error: deviceError,
    };
  }

  return { success: false, error: "The device did not accept the command." };
}
