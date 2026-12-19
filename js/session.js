import { encode, decode } from "./storage.js";

export const HISTORY_LIMIT = 50;
const MAX_CHARS = 8 * 1024 * 1024;

function push(stack,json) {
    stack.push(json);
    let total = stack.reduce((n,s)=>n+s.length,0);
    while (stack.length > HISTORY_LIMIT || total > MAX_CHARS) total -= stack.shift().length;
}

// Store validated snapshots, never renderer objects or transient input.
export class History {
    constructor(project) {
        this.project = project;
        this.json = encode(project);
        this.past = [];
        this.future = [];
    }

    get canUndo() { return this.past.length > 0; }
    get canRedo() { return this.future.length > 0; }

    commit(next) {
        if (next.id !== this.project.id) throw Error("다른 프로젝트를 편집할 수 없습니다.");
        const json = encode(next);
        if (json === this.json) return false;
        push(this.past,this.json);
        this.future.length = 0;
        this.project = next;
        this.json = json;
        return true;
    }

    restore(from,to) {
        if (!from.length) return false;
        const next = decode(from.at(-1));
        push(to,this.json);
        this.json = from.pop();
        this.project = next;
        return true;
    }

    undo() { return this.restore(this.past,this.future); }
    redo() { return this.restore(this.future,this.past); }
}

export class Session extends History {
    constructor(project,revision,db) {
        super(project);
        this.revision = revision;
        this.saved = revision === null ? null : this.json;
        this.db = db;
        this.pending = null;
    }

    get dirty() { return this.json !== this.saved; }

    save() {
        if (!this.pending) this.pending = this.flush().finally(() => { this.pending = null; });
        return this.pending;
    }

    async flush() {
        do {
            const {project,json,revision} = this;
            this.revision = await this.db.put(project,revision);
            this.saved = json;
        } while (this.dirty);
    }
}
