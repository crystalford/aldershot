/** What runs the jobs, and the door they go through (src/job-start.ts, which says why and has all of the deciding). */
import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env.ts";
import { letIn, woken, type Kept, type Places } from "./job-start.ts";
import { consume, consumeDeadLetter, MAX_DELIVERIES, type JobMessage } from "./queue.ts";

/** One job: written down, and done when it wakes. Cut off, Cloudflare wakes it again. */
export class JobRunner extends DurableObject<Env> {
  async take(body: JobMessage, delay = 0): Promise<void> {
    await this.ctx.storage.put<Kept>("job", { body, attempts: 0 });
    await this.ctx.storage.setAlarm(Date.now() + delay * 1000);
  }
  async alarm(): Promise<void> {
    const store = this.ctx.storage, gate = this.env.JOB_GATE!, door = gate.get(gate.idFromName("door")), me = this.ctx.id.toString();
    await woken(await store.get<Kept>("job"), {
      keep: (job) => store.put("job", job),
      forget: () => store.deleteAll(),
      wakeIn: (ms) => store.setAlarm(Date.now() + ms),
      enter: (who) => door.enter(me, who),
      leave: () => door.leave(me),
      run: (batch) => consume(batch, this.env),
      closeOut: (batch) => consumeDeadLetter(batch, this.env),
    }, MAX_DELIVERIES);
  }
}

/** Who is running, so that not everything runs at once and no one person has all of it. */
export class JobGate extends DurableObject<Env> {
  async enter(id: string, who: string): Promise<boolean> {
    const r = letIn((await this.ctx.storage.get<Places>("places")) ?? {}, id, who, Date.now());
    await this.ctx.storage.put("places", r.places);
    return r.in;
  }
  async leave(id: string): Promise<void> {
    const places = (await this.ctx.storage.get<Places>("places")) ?? {};
    delete places[id];
    await this.ctx.storage.put("places", places);
  }
}
