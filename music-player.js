document.addEventListener("DOMContentLoaded", () => {
    // Built-in songs (make sure the file paths match your folder!)
    const playlist = [
        { title: "Song One", file: "sound/sound1.wav", custom: false },
        { title: "Song Two", file: "sound/sound2.wav", custom: false },
        { title: "Song Three", file: "sound/sound3.wav", custom: false }
    ];

    const audio = document.getElementById("audio-player");
    const titleDisplay = document.getElementById("song-title");
    const playBtn = document.getElementById("play-btn");
    const prevBtn = document.getElementById("prev-btn");
    const nextBtn = document.getElementById("next-btn");
    const fileInput = document.getElementById("music-upload");
    const playlistEl = document.getElementById("playlist");
    const messageEl = document.getElementById("music-message");

    // Nothing to do on pages without the player
    if (!audio || !titleDisplay || !playBtn || !prevBtn || !nextBtn) return;

    const playIcon = playBtn.querySelector("i");
    let currentTrack = 0;

    /* ---------- Saving uploaded songs in the browser (IndexedDB) ----------
       Uploaded songs stay on this device only. They are never uploaded
       anywhere, and they're still there next time the page is opened.
       If the browser blocks storage, uploads still work until the page closes. */

    const DB_NAME = "vuyi-music";
    const STORE = "tracks";

    function openDB() {
        return new Promise((resolve, reject) => {
            if (!window.indexedDB) return reject(new Error("IndexedDB not available"));
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = () => {
                req.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }

    const dbPromise = openDB().catch(() => null);

    async function dbSave(name, blob) {
        const db = await dbPromise;
        if (!db) return null;
        return new Promise(resolve => {
            try {
                const tx = db.transaction(STORE, "readwrite");
                const req = tx.objectStore(STORE).add({ name, blob });
                req.onsuccess = () => resolve(req.result);
                tx.onerror = tx.onabort = () => resolve(null); // e.g. storage full
            } catch (e) {
                resolve(null);
            }
        });
    }

    async function dbAll() {
        const db = await dbPromise;
        if (!db) return [];
        return new Promise(resolve => {
            try {
                const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => resolve([]);
            } catch (e) {
                resolve([]);
            }
        });
    }

    async function dbDelete(id) {
        const db = await dbPromise;
        if (!db || id === null) return;
        try {
            db.transaction(STORE, "readwrite").objectStore(STORE).delete(id);
        } catch (e) { /* ignore */ }
    }

    /* ---------- Player ---------- */

    function showMessage(text) {
        if (messageEl) messageEl.textContent = text;
    }

    function titleFromFile(name) {
        return name.replace(/\.[^.]+$/, "");
    }

    function isAudioFile(file) {
        return file.type.startsWith("audio/") || /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|weba|webm)$/i.test(file.name);
    }

    function loadTrack(index) {
        audio.src = playlist[index].file;
        titleDisplay.textContent = playlist[index].title;
        renderPlaylist();
    }

    // play() returns a promise that can be rejected (autoplay rules, missing file)
    function safePlay() {
        const promise = audio.play();
        if (promise !== undefined) {
            promise.catch(err => console.warn("Playback failed:", err));
        }
    }

    function playTrack(index) {
        currentTrack = index;
        loadTrack(currentTrack);
        safePlay();
    }

    function togglePlay() {
        if (audio.paused) {
            safePlay();
        } else {
            audio.pause();
        }
    }

    function nextTrack() {
        playTrack((currentTrack + 1) % playlist.length);
    }

    function prevTrack() {
        playTrack((currentTrack - 1 + playlist.length) % playlist.length);
    }

    function removeTrack(index) {
        const track = playlist[index];
        if (!track.custom) return;

        const wasCurrent = index === currentTrack;
        if (wasCurrent) audio.pause();

        URL.revokeObjectURL(track.file);
        dbDelete(track.id);
        playlist.splice(index, 1);

        if (wasCurrent) {
            currentTrack = 0;
            loadTrack(currentTrack);
        } else {
            if (index < currentTrack) currentTrack--;
            renderPlaylist();
        }
    }

    // Draws the list of songs (built with textContent so file names can't inject HTML)
    function renderPlaylist() {
        if (!playlistEl) return;
        playlistEl.textContent = "";

        playlist.forEach((track, i) => {
            const row = document.createElement("div");
            row.className = "track" + (i === currentTrack ? " active" : "");

            const nameBtn = document.createElement("button");
            nameBtn.type = "button";
            nameBtn.className = "track-name";
            nameBtn.textContent = track.title;
            nameBtn.title = track.title;
            nameBtn.addEventListener("click", () => playTrack(i));
            row.appendChild(nameBtn);

            if (track.custom) {
                const removeBtn = document.createElement("button");
                removeBtn.type = "button";
                removeBtn.className = "track-remove";
                removeBtn.setAttribute("aria-label", "Remove " + track.title);
                removeBtn.textContent = "\u00D7";
                removeBtn.addEventListener("click", () => removeTrack(i));
                row.appendChild(removeBtn);
            }

            playlistEl.appendChild(row);
        });
    }

    async function addFiles(fileList) {
        const added = [];
        let skipped = 0;

        for (const file of fileList) {
            if (!isAudioFile(file)) {
                skipped++;
                continue;
            }
            const id = await dbSave(file.name, file);
            const track = {
                title: titleFromFile(file.name),
                file: URL.createObjectURL(file),
                custom: true,
                id
            };
            playlist.push(track);
            added.push(track);
        }

        if (added.length > 0) {
            showMessage(
                `Added ${added.length} song${added.length > 1 ? "s" : ""}` +
                (skipped ? ` (${skipped} skipped - not audio)` : "")
            );
            playTrack(playlist.indexOf(added[0]));
        } else if (skipped > 0) {
            showMessage("That file isn't an audio file. Try an MP3, WAV, OGG or M4A.");
        }
    }

    // Keep the button icon in sync with what the audio is really doing
    audio.addEventListener("play", () => {
        if (playIcon) playIcon.className = "fa-solid fa-pause";
    });
    audio.addEventListener("pause", () => {
        if (playIcon) playIcon.className = "fa-solid fa-play";
    });

    // Let the person know if a sound file is missing
    audio.addEventListener("error", () => {
        titleDisplay.textContent = playlist[currentTrack].title + " (file not found)";
    });

    playBtn.addEventListener("click", togglePlay);
    nextBtn.addEventListener("click", nextTrack);
    prevBtn.addEventListener("click", prevTrack);

    // Automatically play the next song when the current one finishes
    audio.addEventListener("ended", nextTrack);

    if (fileInput) {
        fileInput.addEventListener("change", async () => {
            await addFiles(Array.from(fileInput.files));
            fileInput.value = ""; // lets the same file be added again later
        });
    }

    loadTrack(currentTrack);

    // Bring back songs the player added on earlier visits
    dbAll().then(saved => {
        saved.forEach(rec => {
            playlist.push({
                title: titleFromFile(rec.name),
                file: URL.createObjectURL(rec.blob),
                custom: true,
                id: rec.id
            });
        });
        if (saved.length > 0) renderPlaylist();
    });
});
