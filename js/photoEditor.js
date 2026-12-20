import { preparePhoto } from "./photos.js";

const $ = selector => document.querySelector(selector);

export function thumbnail(blob) {
    const image = new Image();
    const url = URL.createObjectURL(blob);
    image.alt = "";
    image.className = "thumbnail";
    image.onload = () => URL.revokeObjectURL(url);
    image.onerror = () => {
        URL.revokeObjectURL(url);
        image.remove();
    };
    image.src = url;
    return image;
}

export function photoEditor() {
    const picker = $("#photo-file");
    const choose = $("#choose-photo");
    const remove = $("#remove-photo");
    const show = $("#show-photo");
    const preview = $("#photo-preview");
    let blob, generation = 0;

    function busy(on) {
        for (const button of document.querySelectorAll("#collectible button:not(#cancel)"))
            button.disabled = on;
        choose.textContent = on ? "변환 중…" : blob ? "사진 교체" : "사진 추가";
    }

    function reset(photo) {
        generation++;
        blob = photo?.blob;
        show.checked = photo?.show ?? true;
        remove.hidden = $("#photo-mode").hidden = !blob;
        preview.replaceChildren(...(blob ? [thumbnail(blob)] : []));
        busy(false);
    }

    choose.onclick = () => picker.click();
    remove.onclick = () => {
        reset();
        $("#item-error").textContent = "";
        choose.focus();
    };
    $("#editor").addEventListener("close",() => reset());
    picker.onchange = async () => {
        const file = picker.files[0];
        picker.value = "";
        if (!file) return;
        const ticket = ++generation;
        busy(true);
        try {
            const next = await preparePhoto(file);
            if (ticket === generation) reset({blob:next,show:show.checked});
        } catch (error) {
            if (ticket === generation) $("#item-error").textContent = error.message;
        } finally {
            if (ticket === generation) busy(false);
        }
    };
    return {
        reset,
        changes(photos,id) {
            const old = photos.get(id);
            if (old?.blob === blob && (!blob || old.show === show.checked)) return photos;
            const next = new Map(photos);
            if (blob) next.set(id,{blob,show:show.checked});
            else next.delete(id);
            return next;
        }
    };
}
