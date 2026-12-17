import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import type { ThreadChoice } from "../shared/settings";
import { defaultStorePath } from "./store";

const FileSchema = z.object({ version: z.literal(1), choices: z.record(z.string(), z.enum(["on", "off"])) });

export function defaultChoicePath(): string {
  return join(dirname(defaultStorePath()), "choices.json");
}

/** The user's per-agent start choice, persisted so a restart keeps it. A damaged file reads as empty. */
export function createChoiceStore(path = defaultChoicePath(), onChange?: () => void) {
  let tail: Promise<unknown> = Promise.resolve();
  const serialize = <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task, task);
    tail = run.catch(() => undefined);
    return run;
  };
  const read = async (): Promise<Record<string, ThreadChoice>> => {
    try {
      const parsed = FileSchema.safeParse(JSON.parse(await readFile(path, "utf8")));
      return parsed.success ? parsed.data.choices : {};
    } catch { return {}; }
  };
  const write = async (choices: Record<string, ThreadChoice>) => {
    await mkdir(dirname(path), { recursive: true });
    const temp = `${path}.${randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify({ version: 1, choices }, null, 2), "utf8");
    await rename(temp, path);
  };
  return {
    /** Drops the choices of these agents. */
    remove: (agentIds: readonly string[]): Promise<void> => serialize(async () => {
      const choices = await read();
      const gone = agentIds.filter((id) => id in choices);
      if (!gone.length) return;
      for (const id of gone) delete choices[id];
      await write(choices);
      onChange?.();
    }),
    all: (): Promise<Record<string, ThreadChoice>> => serialize(read),
    get: (agentId: string): Promise<ThreadChoice | undefined> => serialize(async () => (await read())[agentId]),
    /** `undefined` removes the choice. */
    set: (agentId: string, choice: ThreadChoice | undefined): Promise<void> => serialize(async () => {
      const choices = await read();
      if (choices[agentId] === choice) return;
      if (choice) choices[agentId] = choice; else delete choices[agentId];
      await write(choices);
      onChange?.();
    }),
  };
}

export type ChoiceStore = ReturnType<typeof createChoiceStore>;
