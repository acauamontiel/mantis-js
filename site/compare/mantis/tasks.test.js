import { afterEach, beforeEach, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import page from "./index.html?raw";
import "./tasks.js";

// The tests run against the markup of the page that is measured, so the two cannot drift.
const markup = new DOMParser().parseFromString(page, "text/html").body.innerHTML;
const find = (name) => document.querySelector(`[data-ref="${name}"]`);
const items = () => [...document.querySelectorAll("li")];
const titles = () => items().map((item) => item.querySelector("span").textContent);

async function add(title) {
	await userEvent.fill(find("input"), title);
	await userEvent.click(document.querySelector("form button"));
}

beforeEach(() => {
	document.body.innerHTML = markup;
});

afterEach(() => {
	document.body.innerHTML = "";
});

test("a submitted title becomes a task, and the field is emptied", async () => {
	await add("Write the page");
	await add("Measure it");
	expect(titles()).toEqual(["Write the page", "Measure it"]);
	expect(find("input").value).toBe("");
	expect(find("left").textContent).toBe("2");
});

test("an empty title adds nothing", async () => {
	await userEvent.click(document.querySelector("form button"));
	expect(items()).toEqual([]);
	// Firefox keeps the bubble of the refused field over the page, where the next test clicks: it goes with the focus.
	find("input").blur();
});

test("a checked task is done and no longer counted", async () => {
	await add("Write the page");
	await add("Measure it");
	await userEvent.click(items()[0].querySelector("input"));
	expect(items().map((item) => item.classList.contains("is-done"))).toEqual([true, false]);
	expect(find("left").textContent).toBe("1");
	await userEvent.click(items()[0].querySelector("input"));
	expect(find("left").textContent).toBe("2");
});

test("the remove button of a task names it and removes it", async () => {
	await add("Write the page");
	await add("Measure it");
	const remove = items()[0].querySelector("button");
	expect(remove.getAttribute("aria-label")).toBe("Remove Write the page");
	await userEvent.click(remove);
	expect(titles()).toEqual(["Measure it"]);
});

test("a thousand tasks are added, completed and cleared at once", async () => {
	await add("Write the page");
	await userEvent.click(find("seed"));
	expect(items()).toHaveLength(1001);
	expect(titles().at(-1)).toBe("Task 1000");
	await userEvent.click(find("complete"));
	expect(find("left").textContent).toBe("0");
	expect(items().every((item) => item.querySelector("input").checked)).toBe(true);
	await userEvent.click(find("clear"));
	expect(items()).toEqual([]);
});

test("tasks survive a move of the element in the document", async () => {
	await add("Write the page");
	const host = document.querySelector("x-tasks");
	document.body.append(document.createElement("hr"), host);
	expect(titles()).toEqual(["Write the page"]);
});
