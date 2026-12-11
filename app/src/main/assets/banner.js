// Homepage banner manager. Original image bytes are uploaded unchanged (no canvas resize/crop).
(function () {
  const tabs = document.querySelector(".tabs");
  if (!tabs || !document.getElementById("panel")) return;

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Website Banner";
  button.addEventListener("click", () => window.tab("banner"));
  tabs.appendChild(button);

  const panel = document.getElementById("panel");
  const section = document.createElement("div");
  section.id = "banner";
  section.className = "card hidden";
  section.innerHTML = `
    <div class="row"><h3>Homepage Banner</h3><button type="button" id="bannerRefresh" style="background:#52616f">Refresh</button></div>
    <p class="muted">Upload a banner from your phone gallery. The original image is stored without resizing, cropping or stretching.</p>
    <label class="muted" for="bannerFile">Choose image from Gallery</label>
    <input id="bannerFile" type="file" accept="image/*">
    <div id="bannerPreviewWrap" style="margin:10px 0;display:none">
      <img id="bannerPreview" alt="Homepage banner preview" style="display:block;max-width:100%;height:auto;object-fit:contain;border:1px solid #e4e8ed;border-radius:10px">
      <p id="bannerDimensions" class="muted"></p>
    </div>
    <div class="row" style="flex-wrap:wrap">
      <button type="button" id="bannerSave">Upload & Save Banner</button>
      <button type="button" id="bannerDelete" style="background:#a33">Remove Banner</button>
    </div>
    <p id="bannerMsg" class="muted" aria-live="polite"></p>
    <div id="currentBanner" class="item"></div>
  `;
  panel.appendChild(section);

  const $ = (id) => document.getElementById(id);
  let currentPath = null;
  let selectedDimensions = null;

  window.tab = function (id) {
    ["dash", "orders", "products", "banner"].forEach((key) => {
      const el = document.getElementById(key);
      if (el) el.classList.toggle("hidden", key !== id);
    });
    if (id === "orders" && typeof window.loadOrders === "function") window.loadOrders();
    if (id === "products" && typeof window.loadProducts === "function") window.loadProducts();
    if (id === "banner") loadBanner();
  };

  function message(value) { $("bannerMsg").textContent = value; }
  function imageDimensions(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const size = { width: img.naturalWidth, height: img.naturalHeight };
        URL.revokeObjectURL(url);
        resolve(size);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("ছবিটি পড়া যাচ্ছে না। অন্য ছবি বেছে নাও।")); };
      img.src = url;
    });
  }

  $("bannerFile").addEventListener("change", async () => {
    const file = $("bannerFile").files[0];
    selectedDimensions = null;
    if (!file) { $("bannerPreviewWrap").style.display = "none"; return; }
    if (!file.type.startsWith("image/")) { message("শুধু image file আপলোড করো।"); $("bannerFile").value = ""; return; }
    try {
      selectedDimensions = await imageDimensions(file);
      $("bannerPreview").src = URL.createObjectURL(file);
      $("bannerDimensions").textContent = "Original size: " + selectedDimensions.width + " × " + selectedDimensions.height + " px";
      $("bannerPreviewWrap").style.display = "block";
      message("Preview ready. Original dimensions will be preserved.");
    } catch (e) { message(e.message); }
  });

  async function loadBanner() {
    if (!window.db) { message("Supabase connection পাওয়া যায়নি।"); return; }
    $("currentBanner").textContent = "Loading current banner...";
    const { data, error } = await window.db.from("store_settings")
      .select("banner_url,banner_width,banner_height,banner_path")
      .eq("id", "homepage").maybeSingle();
    if (error) {
      $("currentBanner").textContent = "Setup required: " + error.message;
      return;
    }
    currentPath = data && data.banner_path ? data.banner_path : null;
    if (data && data.banner_url) {
      $("currentBanner").innerHTML = '<b>Current website banner</b><br><img src="' +
        String(data.banner_url).replace(/&/g, "&amp;").replace(/"/g, "&quot;") +
        '" alt="Current homepage banner" style="display:block;max-width:100%;height:auto;object-fit:contain;margin-top:8px;border-radius:8px">' +
        '<p class="muted">Saved original size: ' + Number(data.banner_width || 0) + ' × ' +
        Number(data.banner_height || 0) + ' px</p>';
    } else {
      $("currentBanner").textContent = "No homepage banner uploaded yet.";
    }
  }

  async function saveBanner() {
    if (!window.db) { message("Supabase connection পাওয়া যায়নি।"); return; }
    const file = $("bannerFile").files[0];
    if (!file || !selectedDimensions) { message("আগে Gallery থেকে একটি ছবি বেছে নাও।"); return; }
    const save = $("bannerSave");
    save.disabled = true;
    message("Uploading original image...");
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90) || "banner-image";
      const path = Date.now() + "-" + safeName;
      const { error: uploadError } = await window.db.storage.from("banner-images")
        .upload(path, file, { cacheControl: "3600", contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const { data: publicData } = window.db.storage.from("banner-images").getPublicUrl(path);
      const { error: saveError } = await window.db.from("store_settings").upsert({
        id: "homepage",
        banner_url: publicData.publicUrl,
        banner_path: path,
        banner_width: selectedDimensions.width,
        banner_height: selectedDimensions.height,
        updated_at: new Date().toISOString()
      }, { onConflict: "id" });
      if (saveError) throw saveError;
      $("bannerFile").value = "";
      selectedDimensions = null;
      $("bannerPreviewWrap").style.display = "none";
      message("Banner uploaded and saved. Original file and dimensions preserved.");
      await loadBanner();
    } catch (e) {
      message("Upload failed: " + (e.message || String(e)) + ". Run supabase/banner_setup.sql first if not already done.");
    } finally { save.disabled = false; }
  }

  async function deleteBanner() {
    if (!window.db) { message("Supabase connection পাওয়া যায়নি।"); return; }
    if (!confirm("বর্তমান Homepage Banner মুছে ফেলবে?")) return;
    const del = $("bannerDelete");
    del.disabled = true;
    try {
      const { error } = await window.db.from("store_settings").update({
        banner_url: null, banner_path: null, banner_width: null, banner_height: null,
        updated_at: new Date().toISOString()
      }).eq("id", "homepage");
      if (error) throw error;
      if (currentPath) {
        const { error: removeError } = await window.db.storage.from("banner-images").remove([currentPath]);
        if (removeError) message("Banner setting cleared; old file cleanup failed: " + removeError.message);
        else message("Homepage banner removed.");
      } else message("Homepage banner removed.");
      await loadBanner();
    } catch (e) { message("Could not remove banner: " + (e.message || String(e))); }
    finally { del.disabled = false; }
  }

  $("bannerRefresh").addEventListener("click", loadBanner);
  $("bannerSave").addEventListener("click", saveBanner);
  $("bannerDelete").addEventListener("click", deleteBanner);
})();