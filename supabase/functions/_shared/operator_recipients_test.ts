import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { operatorRecipients } from "./operator_recipients.ts";

const PRIMARY = "OPERATOR_RECIPIENTS_TEST_PRIMARY";
const FALLBACK = "OPERATOR_RECIPIENTS_TEST_FALLBACK";

function withEnv(values: Record<string, string>, run: () => void) {
  for (const name of [PRIMARY, FALLBACK]) Deno.env.delete(name);
  for (const [name, value] of Object.entries(values)) Deno.env.set(name, value);
  try {
    run();
  } finally {
    for (const name of [PRIMARY, FALLBACK]) Deno.env.delete(name);
  }
}

Deno.test("operator recipients are empty when no recipient env is configured", () => {
  withEnv({}, () => {
    assertEquals(operatorRecipients(PRIMARY, FALLBACK), []);
  });
  withEnv({ [PRIMARY]: " , ", [FALLBACK]: "" }, () => {
    assertEquals(operatorRecipients(PRIMARY, FALLBACK), []);
  });
});

Deno.test("operator recipients come from the first env var with an address", () => {
  withEnv({ [PRIMARY]: "", [FALLBACK]: " ops@example.org , desk@example.org " }, () => {
    assertEquals(operatorRecipients(PRIMARY, FALLBACK), [
      "ops@example.org",
      "desk@example.org",
    ]);
  });
  withEnv({ [PRIMARY]: "alerts@example.org", [FALLBACK]: "ops@example.org" }, () => {
    assertEquals(operatorRecipients(PRIMARY, FALLBACK), ["alerts@example.org"]);
  });
});
