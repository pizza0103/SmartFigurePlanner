import { encode, decode } from "./storage.js";
import { validatePhotos } from "./photos.js";

export const HISTORY_LIMIT = 50;
const MAX_CHARS = 8 * 1024 * 1024;

function push(stack,{json,photos}) {
    // Maps are replaced on edit. History shares immutable Blobs across moves.
    stack.push({json,photos});
    let total = stack.reduce((n,s)=>n+s.json.length,0);
    while (stack.length > HISTORY_LIMIT || total > MAX_CHARS) total -= stack.shift().json.length;
}

// Store validated snapshots, never renderer objects or transient input.
export class History {
    constructor(project,photos=new Map()) {
        this.project = project;
        this.photos = validatePhotos(project,photos);
        this.json = encode(project);
        this.past = [];
        this.future = [];
    }

    get canUndo() { return this.past.length > 0; }
    get canRedo() { return this.future.length > 0; }

    commit(next,photos) {
        if (next.id !== this.project.id) throw Error("다른 프로젝트를 편집할 수 없습니다.");
        const json = encode(next);
        if (!photos) {
            photos = this.photos;
            if (photos.size && next.collectibles.length < this.project.collectibles.length) {
                const ids = new Set(next.collectibles.map(c => c.id));
                photos = new Map([...photos].filter(([id]) => ids.has(id)));
            }
        }
        validatePhotos(next,photos);
        if (json === this.json && photos === this.photos) return false;
        push(this.past,this);
        this.future.length = 0;
        this.photos = photos;
        this.project = next;
        this.json = json;
        return true;
    }

    restore(from,to) {
        if (!from.length) return false;
        const next = decode(from.at(-1).json);
        push(to,this);
        const {json,photos} = from.pop();
        this.json = json;
        this.photos = photos;
        this.project = next;
        return true;
    }

    undo() { return this.restore(this.past,this.future); }
    redo() { return this.restore(this.future,this.past); }
}

export class Session extends History {
    constructor(project,revision,db,photos) {
        super(project,photos);
        this.savedPhotos = this.photos;
        this.revision = revision;
        this.saved = revision === null ? null : this.json;
        this.db = db;
        this.pending = null;
    }

    get dirty() { return this.json !== this.saved || this.photos !== this.savedPhotos; }

    save() {
        if (!this.pending) this.pending = this.flush().finally(() => { this.pending = null; });
        return this.pending;
    }

    async flush() {
        do {
            const {project,json,revision,photos} = this;
            this.revision = await this.db.put(project,revision,photos);
            this.saved = json;
            this.savedPhotos = photos;
        } while (this.dirty);
    }
}
