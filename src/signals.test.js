import { expect, test } from "vitest";
import { effect, signal } from "./signals.js";

test("a signal holds a value that set() replaces", () => {
	const count = signal(1);
	expect(count.get()).toBe(1);

	count.set(2);

	expect(count.get()).toBe(2);
});

test("an effect runs immediately and again, synchronously, when a signal it read changes", () => {
	const count = signal(0);
	const seen = [];
	effect(() => {
		seen.push(count.get());
	});
	expect(seen).toEqual([0]);

	count.set(1);

	expect(seen).toEqual([0, 1]);
});

test("set() with an Object.is-equal value does nothing", () => {
	const value = signal(Number.NaN);
	let runs = 0;
	effect(() => {
		value.get();
		runs++;
	});

	value.set(Number.NaN);
	expect(runs).toBe(1);

	value.set(0);
	value.set(0);
	expect(runs).toBe(2);

	value.set(-0);
	expect(runs).toBe(3);
});

test("reading a signal outside an effect does not subscribe anything", () => {
	const count = signal(0);
	let runs = 0;
	effect(() => {
		runs++;
	});

	count.get();
	count.set(1);

	expect(runs).toBe(1);
});

test("an effect depends only on the signals it read in its latest run", () => {
	const useFirst = signal(true);
	const first = signal("a");
	const second = signal("b");
	const seen = [];
	effect(() => {
		seen.push(useFirst.get() ? first.get() : second.get());
	});

	second.set("b2");
	expect(seen).toEqual(["a"]);

	useFirst.set(false);
	expect(seen).toEqual(["a", "b2"]);

	first.set("a2");
	expect(seen).toEqual(["a", "b2"]);

	second.set("b3");
	expect(seen).toEqual(["a", "b2", "b3"]);
});

test("dispose stops an effect, and calling it twice is harmless", () => {
	const count = signal(0);
	let runs = 0;
	const dispose = effect(() => {
		count.get();
		runs++;
	});

	dispose();
	dispose();
	count.set(1);

	expect(runs).toBe(1);
});

test("the function an effect returns is its cleanup: it runs before the next run and on dispose", () => {
	const count = signal(0);
	const log = [];
	const dispose = effect(() => {
		const value = count.get();
		log.push(`run ${value}`);
		return () => log.push(`cleanup ${value}`);
	});

	count.set(1);
	expect(log).toEqual(["run 0", "cleanup 0", "run 1"]);

	dispose();
	expect(log).toEqual(["run 0", "cleanup 0", "run 1", "cleanup 1"]);
});

test("a cleanup does not subscribe the effect to what it reads", () => {
	const count = signal(0);
	const other = signal(0);
	let runs = 0;
	effect(() => {
		count.get();
		runs++;
		return () => other.get();
	});

	count.set(1);
	other.set(1);

	expect(runs).toBe(2);
});

test("an effect that disposes itself while running does not run again", () => {
	const count = signal(0);
	let runs = 0;
	let dispose;
	dispose = effect(() => {
		runs++;
		if (count.get() === 1) dispose();
		count.get();
	});

	count.set(1);
	count.set(2);

	expect(runs).toBe(2);
});

test("an effect whose first run throws is disposed and the error reaches the caller", () => {
	const count = signal(0);
	let runs = 0;

	expect(() =>
		effect(() => {
			runs++;
			count.get();
			throw new Error("first run failed");
		}),
	).toThrow("first run failed");

	count.set(1);
	expect(runs).toBe(1);
});
