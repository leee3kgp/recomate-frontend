import { requireLogin, apiFetch, ApiError } from "./api.js";
import { createPosterCard, normalizeItem } from "./popular.js";

// =====================================
// RecoMate - 작품 검색 (로그인 전용, 작품 상세와 같은 정책)
// GET /api/contents/search?query=  → { query, items[] } (items 는 인기 목록과 같은 모양, 최대 20개)
// 검색어는 주소(?q=)에 남겨 새로고침·뒤로 가기에도 유지
// 카드를 누르면 작품 상세(detail.html)로 이동
// =====================================

const MAX_LENGTH = 50;
const SKELETON_COUNT = 8;

const $ = (selector) => document.querySelector(selector);

const form = $("#search-form");
const input = $("#q");
const resultCount = $("#result-count");
const body = $("#search-body");
const status = $("#search-status");

let requestId = 0;

const el = (tag, className, text) => {
    const node = document.createElement(tag);

    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;

    return node;
};

// 서버와 같은 규칙: 앞뒤 공백 제거 + 연속 공백 하나로
const normalize = (value) => String(value || "").trim().replace(/\s+/g, " ");

function showSkeleton() {
    body.setAttribute("aria-busy", "true");
    resultCount.textContent = "찾는 중…";

    const grid = el("div", "grid posters");

    grid.setAttribute("aria-hidden", "true");
    grid.innerHTML = Array.from({ length: SKELETON_COUNT }, () => `
        <div class="poster-card">
            <div class="poster skeleton"></div>
            <div><div class="line skeleton"></div><div class="line skeleton short"></div></div>
        </div>`).join("");

    body.replaceChildren(grid);
}

function showState(title, text, error = false) {
    body.setAttribute("aria-busy", "false");

    const box = el("div", "empty");

    box.append(el("h3", "", title), el("p", "", text));

    if (error) box.setAttribute("role", "alert");

    body.replaceChildren(box);
    status.textContent = title;
}

function render(query, items) {
    body.setAttribute("aria-busy", "false");
    resultCount.textContent = `'${query}' 검색 결과 ${items.length}개`;

    if (!items.length) {
        showState("검색 결과가 없어요", "다른 제목이나 원제로 검색해보세요.");
        return;
    }

    const grid = el("div", "grid posters");

    grid.append(...items.map((item) => createPosterCard(item)));
    body.replaceChildren(grid);
    status.textContent = `작품 ${items.length}개를 찾았어요`;
}

function errorText(error) {
    if (error instanceof ApiError) {
        if (error.code === "NETWORK_ERROR") return error.message;
        if (error.code === "VALIDATION_ERROR") return `검색어는 1~${MAX_LENGTH}자로 입력해주세요.`;
        if (error.status === 429) return "요청이 많아 잠시 후 다시 시도해주세요.";
    }

    return "검색하지 못했어요. 잠시 후 다시 시도해주세요.";
}

async function search(query) {
    const id = ++requestId;

    showSkeleton();

    try {
        const data = await apiFetch(`/api/contents/search?query=${encodeURIComponent(query)}`);
        const items = (Array.isArray(data?.items) ? data.items : []).map(normalizeItem);

        if (id === requestId) render(data?.query || query, items);
    } catch (error) {
        if (id !== requestId) return;

        console.error("검색 API 에러:", error);
        resultCount.textContent = "";
        showState("검색하지 못했어요", errorText(error), true);
    }
}

function writeUrl(query) {
    const url = new URL(window.location.href);

    url.searchParams.set("q", query);
    window.history.pushState({ q: query }, "", url);
}

form.addEventListener("submit", (e) => {
    e.preventDefault();

    const query = normalize(input.value);

    if (!query) {
        input.focus();
        return;
    }

    input.value = query;
    writeUrl(query);
    search(query);
});

// 뒤로 가기·앞으로 가기: 주소의 검색어로 다시 검색
window.addEventListener("popstate", () => start(false));

function start(focus = true) {
    const query = normalize(new URLSearchParams(window.location.search).get("q")).slice(0, MAX_LENGTH);

    input.value = query;

    if (query) {
        search(query);
    } else {
        requestId += 1;
        resultCount.textContent = "";
        showState("무엇을 찾고 있나요?", "보고 싶은 영화나 드라마 제목을 입력해보세요.");
        if (focus) input.focus();
    }
}

await requireLogin();

start();
