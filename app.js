(() => {
  "use strict";

  /* ---------- Storage keys ---------- */
  const KEY_WORKS = "kansou_works_v1";
  const KEY_GENRES = "kansou_genres_v1";
  const KEY_TITLE = "kansou_title_v1";
  const DEFAULT_GENRES = ["本", "漫画", "アニメ", "ドラマ", "映画"];
  const DEFAULT_TITLE = "感想帳";

  const OUTPUT_W = 500;
  const OUTPUT_H = Math.round((OUTPUT_W * 1200) / 762); // ~787

  /* ---------- Storage helpers ---------- */
  function loadWorks() {
    try {
      const raw = localStorage.getItem(KEY_WORKS);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      console.error("works load failed", e);
      return [];
    }
  }
  function saveWorks(works) {
    try {
      localStorage.setItem(KEY_WORKS, JSON.stringify(works));
      return true;
    } catch (e) {
      console.error("works save failed", e);
      alert("保存に失敗しました。端末の空き容量が不足している可能性があります。写真のサイズを小さくするか、不要な記録を整理してください。");
      return false;
    }
  }
  function loadGenres() {
    try {
      const raw = localStorage.getItem(KEY_GENRES);
      return raw ? JSON.parse(raw) : DEFAULT_GENRES.slice();
    } catch (e) {
      return DEFAULT_GENRES.slice();
    }
  }
  function saveGenres(genres) {
    localStorage.setItem(KEY_GENRES, JSON.stringify(genres));
  }
  function loadTitle() {
    return localStorage.getItem(KEY_TITLE) || DEFAULT_TITLE;
  }
  function saveTitle(title) {
    localStorage.setItem(KEY_TITLE, title);
  }

  /* ---------- State ---------- */
  let works = loadWorks();
  let genres = loadGenres();
  let currentGenreFilter = "ALL";
  let currentSort = "date-desc";
  let editingId = null;
  let pendingPhotoDataUrl = null;
  let currentRating = 0;

  /* ---------- Element refs ---------- */
  const $ = (id) => document.getElementById(id);

  const appTitle = $("app-title");
  const shelfContainer = $("shelf-container");
  const shelfEmpty = $("shelf-empty");
  const genreChips = $("genre-chips");
  const sortSelect = $("sort-select");

  const recordForm = $("record-form");
  const workIdField = $("work-id");
  const fieldTitle = $("field-title");
  const fieldDate = $("field-date");
  const fieldGenre = $("field-genre");
  const fieldSeries = $("field-series");
  const fieldReview = $("field-review");
  const fieldUrl = $("field-url");
  const fieldUrlLink = $("field-url-link");
  const starInput = $("star-input");
  const photoDrop = $("photo-drop");
  const photoInput = $("field-photo");
  const photoPreview = $("photo-preview");
  const photoPlaceholder = $("photo-placeholder");
  const saveButton = $("save-button");
  const deleteButton = $("delete-button");
  const cancelEditButton = $("cancel-edit-button");
  const panelTitleRecord = document.querySelector("#tab-record .panel-title");

  const titleInput = $("title-input");
  const titleSaveBtn = $("title-save-btn");
  const genreListEl = $("genre-list");
  const newGenreInput = $("new-genre-input");
  const addGenreBtn = $("add-genre-btn");
  const exportBtn = $("export-btn");
  const importBtn = $("import-btn");
  const importFileInput = $("import-file-input");
  const dataCount = $("data-count");

  const toastEl = $("toast");

  /* ---------- Toast ---------- */
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2200);
  }

  /* ---------- Tab switching ---------- */
  function switchTab(name) {
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    document.querySelectorAll(".tab-bar-btn").forEach((b) => b.classList.remove("active"));
    $("tab-" + name).classList.add("active");
    document.querySelector(`.tab-bar-btn[data-tab="${name}"]`).classList.add("active");
    $("app-main").scrollTop = 0;
  }
  document.querySelectorAll(".tab-bar-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.tab !== "record") resetForm();
      switchTab(btn.dataset.tab);
      if (btn.dataset.tab === "settings") renderSettings();
    });
  });

  /* ---------- Header title ---------- */
  function renderTitle() {
    const t = loadTitle();
    appTitle.textContent = t;
    titleInput.value = t;
    document.title = t;
  }

  /* ---------- Genre chip filter (bookshelf tab) ---------- */
  function renderGenreChips() {
    genreChips.innerHTML = "";
    const allChip = document.createElement("button");
    allChip.type = "button";
    allChip.className = "genre-chip" + (currentGenreFilter === "ALL" ? " active" : "");
    allChip.textContent = "すべて";
    allChip.addEventListener("click", () => {
      currentGenreFilter = "ALL";
      renderGenreChips();
      renderShelf();
    });
    genreChips.appendChild(allChip);

    genres.forEach((g) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "genre-chip" + (currentGenreFilter === g ? " active" : "");
      chip.textContent = g;
      chip.addEventListener("click", () => {
        currentGenreFilter = g;
        renderGenreChips();
        renderShelf();
      });
      genreChips.appendChild(chip);
    });
  }

  /* ---------- Genre select (record form) ---------- */
  function renderGenreSelect() {
    const prev = fieldGenre.value;
    fieldGenre.innerHTML = "";
    genres.forEach((g) => {
      const opt = document.createElement("option");
      opt.value = g;
      opt.textContent = g;
      fieldGenre.appendChild(opt);
    });
    if (genres.includes(prev)) fieldGenre.value = prev;
  }

  /* ---------- Star rating widget ---------- */
  function renderStarInput() {
    starInput.innerHTML = "";
    for (let i = 1; i <= 5; i++) {
      const s = document.createElement("span");
      s.className = "star" + (i <= currentRating ? " filled" : "");
      s.textContent = i <= currentRating ? "★" : "☆";
      s.dataset.value = i;
      s.setAttribute("role", "radio");
      s.setAttribute("aria-checked", i === currentRating ? "true" : "false");
      s.addEventListener("click", () => {
        currentRating = i;
        renderStarInput();
      });
      starInput.appendChild(s);
    }
  }

  /* ---------- Photo handling ---------- */
  photoDrop.addEventListener("click", () => photoInput.click());
  photoInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    resizeImageToDataUrl(file, OUTPUT_W, OUTPUT_H)
      .then((dataUrl) => {
        pendingPhotoDataUrl = dataUrl;
        photoPreview.src = dataUrl;
        photoPreview.classList.remove("hidden");
        photoPlaceholder.classList.add("hidden");
      })
      .catch((err) => {
        console.error(err);
        alert("画像の読み込みに失敗しました。別の写真をお試しください。");
      });
  });

  function resizeImageToDataUrl(file, outW, outH) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext("2d");

          // cover-fit crop
          const srcRatio = img.width / img.height;
          const dstRatio = outW / outH;
          let sx, sy, sw, sh;
          if (srcRatio > dstRatio) {
            sh = img.height;
            sw = sh * dstRatio;
            sx = (img.width - sw) / 2;
            sy = 0;
          } else {
            sw = img.width;
            sh = sw / dstRatio;
            sx = 0;
            sy = (img.height - sh) / 2;
          }
          ctx.fillStyle = "#F3ECDD";
          ctx.fillRect(0, 0, outW, outH);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
          resolve(canvas.toDataURL("image/jpeg", 0.78));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  /* ---------- URL link preview ---------- */
  function updateUrlLink() {
    const val = fieldUrl.value.trim();
    if (val) {
      fieldUrlLink.href = normalizeUrl(val);
      fieldUrlLink.classList.remove("hidden");
    } else {
      fieldUrlLink.classList.add("hidden");
    }
  }
  fieldUrl.addEventListener("input", updateUrlLink);

  /* ---------- Form reset / prefill ---------- */
  function resetForm() {
    editingId = null;
    pendingPhotoDataUrl = null;
    currentRating = 0;
    workIdField.value = "";
    recordForm.reset();
    photoPreview.classList.add("hidden");
    photoPlaceholder.classList.remove("hidden");
    fieldDate.value = todayStr();
    renderGenreSelect();
    renderStarInput();
    deleteButton.classList.add("hidden");
    cancelEditButton.classList.add("hidden");
    saveButton.textContent = "記録する";
    panelTitleRecord.textContent = "作品を記録する";
    updateUrlLink();
  }

  function todayStr() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  }

  function fillFormForEdit(work) {
    editingId = work.id;
    workIdField.value = work.id;
    fieldTitle.value = work.title;
    fieldDate.value = work.date;
    renderGenreSelect();
    fieldGenre.value = work.genre;
    fieldSeries.value = work.series || "";
    fieldReview.value = work.review || "";
    fieldUrl.value = work.url || "";
    currentRating = work.rating || 0;
    renderStarInput();
    pendingPhotoDataUrl = work.photo || null;
    if (work.photo) {
      photoPreview.src = work.photo;
      photoPreview.classList.remove("hidden");
      photoPlaceholder.classList.add("hidden");
    } else {
      photoPreview.classList.add("hidden");
      photoPlaceholder.classList.remove("hidden");
    }
    deleteButton.classList.remove("hidden");
    cancelEditButton.classList.remove("hidden");
    saveButton.textContent = "更新する";
    panelTitleRecord.textContent = "記録を編集する";
    updateUrlLink();
  }

  cancelEditButton.addEventListener("click", () => {
    resetForm();
    switchTab("shelf");
  });

  /* ---------- Save / Delete ---------- */
  recordForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = fieldTitle.value.trim();
    if (!title) {
      alert("作品名を入力してください。");
      return;
    }
    const now = new Date().toISOString();
    if (editingId) {
      const idx = works.findIndex((w) => w.id === editingId);
      if (idx !== -1) {
        works[idx] = {
          ...works[idx],
          title,
          date: fieldDate.value || todayStr(),
          genre: fieldGenre.value,
          series: fieldSeries.value.trim(),
          review: fieldReview.value.trim(),
          url: normalizeUrl(fieldUrl.value.trim()),
          rating: currentRating,
          photo: pendingPhotoDataUrl,
          updatedAt: now,
        };
      }
      if (saveWorks(works)) {
        showToast("記録を更新しました");
      }
    } else {
      const newWork = {
        id: "w_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
        title,
        date: fieldDate.value || todayStr(),
        genre: fieldGenre.value,
        series: fieldSeries.value.trim(),
        review: fieldReview.value.trim(),
        url: normalizeUrl(fieldUrl.value.trim()),
        rating: currentRating,
        photo: pendingPhotoDataUrl,
        createdAt: now,
        updatedAt: now,
      };
      works.unshift(newWork);
      if (saveWorks(works)) {
        showToast("本棚に記録しました");
      }
    }
    resetForm();
    renderShelf();
    switchTab("shelf");
  });

  function normalizeUrl(u) {
    if (!u) return "";
    if (!/^https?:\/\//i.test(u)) return "https://" + u;
    return u;
  }

  deleteButton.addEventListener("click", () => {
    if (!editingId) return;
    if (!confirm("この記録を削除します。よろしいですか？（元に戻せません）")) return;
    works = works.filter((w) => w.id !== editingId);
    saveWorks(works);
    showToast("記録を削除しました");
    resetForm();
    renderShelf();
    switchTab("shelf");
  });

  /* ---------- Bookshelf rendering ---------- */
  function getFilteredSortedWorks() {
    let list = works.slice();
    if (currentGenreFilter !== "ALL") {
      list = list.filter((w) => w.genre === currentGenreFilter);
    }
    switch (currentSort) {
      case "date-asc":
        list.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
        break;
      case "rating-desc":
        list.sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.date || "").localeCompare(a.date || ""));
        break;
      case "rating-asc":
        list.sort((a, b) => (a.rating || 0) - (b.rating || 0) || (b.date || "").localeCompare(a.date || ""));
        break;
      case "date-desc":
      default:
        list.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
        break;
    }
    return list;
  }

  function renderShelf() {
    const list = getFilteredSortedWorks();
    shelfContainer.innerHTML = "";
    if (list.length === 0) {
      shelfEmpty.classList.remove("hidden");
      return;
    }
    shelfEmpty.classList.add("hidden");

    for (let i = 0; i < list.length; i += 3) {
      const rowItems = list.slice(i, i + 3);
      const shelfRow = document.createElement("div");
      shelfRow.className = "shelf-row";

      const booksWrap = document.createElement("div");
      booksWrap.className = "shelf-books";

      rowItems.forEach((work) => {
        const slot = document.createElement("div");
        slot.className = "book-slot";
        const cover = document.createElement("div");
        cover.className = "book-cover";
        cover.addEventListener("click", () => {
          fillFormForEdit(work);
          switchTab("record");
        });

        if (work.photo) {
          const img = document.createElement("img");
          img.src = work.photo;
          img.alt = work.title;
          img.loading = "lazy";
          cover.appendChild(img);
        } else {
          const noPhoto = document.createElement("div");
          noPhoto.className = "no-photo";
          noPhoto.textContent = work.title;
          cover.appendChild(noPhoto);
        }

        const ratingEl = document.createElement("div");
        ratingEl.className = "book-rating";
        ratingEl.textContent = "★".repeat(work.rating || 0) + "☆".repeat(5 - (work.rating || 0));
        cover.appendChild(ratingEl);

        slot.appendChild(cover);
        booksWrap.appendChild(slot);
      });

      // pad remaining slots invisibly so grid alignment stays left
      for (let p = rowItems.length; p < 3; p++) {
        const spacer = document.createElement("div");
        spacer.className = "book-slot";
        booksWrap.appendChild(spacer);
      }

      const plank = document.createElement("div");
      plank.className = "shelf-plank";

      shelfRow.appendChild(booksWrap);
      shelfRow.appendChild(plank);
      shelfContainer.appendChild(shelfRow);
    }
  }

  sortSelect.addEventListener("change", () => {
    currentSort = sortSelect.value;
    renderShelf();
  });

  /* ---------- Settings: title ---------- */
  titleSaveBtn.addEventListener("click", () => {
    const t = titleInput.value.trim() || DEFAULT_TITLE;
    saveTitle(t);
    renderTitle();
    showToast("タイトルを保存しました");
  });

  /* ---------- Settings: genres ---------- */
  function renderSettings() {
    titleInput.value = loadTitle();
    renderGenreListUI();
    dataCount.textContent = `現在 ${works.length} 件の記録が保存されています。`;
  }

  function renderGenreListUI() {
    genreListEl.innerHTML = "";
    genres.forEach((g) => {
      const li = document.createElement("li");
      const span = document.createElement("span");
      span.textContent = g;
      li.appendChild(span);
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "genre-remove";
      rm.textContent = "削除";
      rm.addEventListener("click", () => {
        const inUse = works.some((w) => w.genre === g);
        const msg = inUse
          ? `「${g}」を使用している記録があります。ジャンルを削除しても記録は残りますが、絞り込みに表示されなくなります。削除しますか？`
          : `「${g}」を削除しますか？`;
        if (!confirm(msg)) return;
        genres = genres.filter((x) => x !== g);
        saveGenres(genres);
        renderGenreListUI();
        renderGenreChips();
        renderGenreSelect();
        showToast("ジャンルを削除しました");
      });
      li.appendChild(rm);
      genreListEl.appendChild(li);
    });
  }

  addGenreBtn.addEventListener("click", () => {
    const name = newGenreInput.value.trim();
    if (!name) return;
    if (genres.includes(name)) {
      alert("同じ名前のジャンルが既にあります。");
      return;
    }
    genres.push(name);
    saveGenres(genres);
    newGenreInput.value = "";
    renderGenreListUI();
    renderGenreChips();
    renderGenreSelect();
    showToast("ジャンルを追加しました");
  });

  /* ---------- Backup export / import ---------- */
  exportBtn.addEventListener("click", () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      title: loadTitle(),
      genres,
      works,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `kansou-cho-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("バックアップを書き出しました");
  });

  importBtn.addEventListener("click", () => importFileInput.click());
  importFileInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!Array.isArray(data.works)) throw new Error("invalid file");
        if (!confirm(`現在の記録 ${works.length} 件を、読み込むデータ ${data.works.length} 件で置き換えます。よろしいですか？`)) return;
        works = data.works;
        if (Array.isArray(data.genres) && data.genres.length) genres = data.genres;
        if (data.title) saveTitle(data.title);
        saveWorks(works);
        saveGenres(genres);
        renderTitle();
        renderGenreChips();
        renderGenreSelect();
        renderShelf();
        renderSettings();
        showToast("バックアップを読み込みました");
      } catch (err) {
        console.error(err);
        alert("ファイルの読み込みに失敗しました。正しいバックアップファイルか確認してください。");
      }
    };
    reader.readAsText(file);
    importFileInput.value = "";
  });

  /* ---------- Init ---------- */
  function init() {
    renderTitle();
    renderGenreChips();
    renderGenreSelect();
    resetForm();
    renderShelf();

    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./service-worker.js").catch(() => {});
      });
    }
  }

  init();
})();
