import { expect, test } from "vitest";
import { batch, bindList, computed, effect, signal, untrack } from "./index.js";

// A scope, the way a page gets one: whatever the bind callback of a list creates belongs to its item.
// Returns the function that disposes the list, and with it the item.
function scoped(fn, items = () => [0]) {
	const template = document.createElement("template");
	template.innerHTML = "<i></i>";
	return bindList(document.createElement("div"), template, items, (item) => item, fn);
}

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

test("an effect that disposes itself while running still has its cleanup called", () => {
	const count = signal(0);
	const log = [];
	let dispose;
	dispose = effect(() => {
		const value = count.get();
		if (value === 1) dispose();
		return () => log.push(`cleanup ${value}`);
	});

	count.set(1);

	expect(log).toEqual(["cleanup 0", "cleanup 1"]);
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

test("a computed is lazy: its function does not run until someone reads it", () => {
	const count = signal(1);
	let runs = 0;
	const double = computed(() => {
		runs++;
		return count.get() * 2;
	});
	expect(runs).toBe(0);

	expect(double.get()).toBe(2);
	expect(runs).toBe(1);

	count.set(2);
	count.set(3);
	expect(runs).toBe(1);

	expect(double.get()).toBe(6);
	expect(runs).toBe(2);
});

test("a computed is cached: reading it again does not run its function", () => {
	const count = signal(1);
	let runs = 0;
	const double = computed(() => {
		runs++;
		return count.get() * 2;
	});

	double.get();
	double.get();
	signal(0).set(1);
	double.get();

	expect(runs).toBe(1);
});

test("an effect follows a computed and re-runs when its value changes", () => {
	const count = signal(1);
	const double = computed(() => count.get() * 2);
	const seen = [];
	effect(() => {
		seen.push(double.get());
	});

	count.set(2);

	expect(seen).toEqual([2, 4]);
});

test("a computed that recomputes to an equal value does not re-run what depends on it", () => {
	const count = signal(1);
	const parity = computed(() => count.get() % 2);
	let computedRuns = 0;
	const label = computed(() => {
		computedRuns++;
		return parity.get() ? "odd" : "even";
	});
	let effectRuns = 0;
	effect(() => {
		label.get();
		effectRuns++;
	});

	count.set(3);

	expect(computedRuns).toBe(1);
	expect(effectRuns).toBe(1);
});

test("a diamond evaluates the join once per write and never shows a mix of old and new values", () => {
	const a = signal(1);
	const b = computed(() => a.get() + 1);
	const c = computed(() => a.get() * 10);
	let joins = 0;
	const d = computed(() => {
		joins++;
		return `${b.get()}/${c.get()}`;
	});
	const seen = [];
	effect(() => {
		seen.push(d.get());
	});

	a.set(2);

	expect(seen).toEqual(["2/10", "3/20"]);
	expect(joins).toBe(2);
});

test("an effect reading a signal and a computed of it sees them agree", () => {
	const a = signal(1);
	const double = computed(() => a.get() * 2);
	const seen = [];
	effect(() => {
		seen.push([a.get(), double.get()]);
	});

	a.set(2);

	expect(seen).toEqual([
		[1, 2],
		[2, 4],
	]);
});

test("a computed depends only on the signals it read in its latest run", () => {
	const useFirst = signal(true);
	const first = signal("a");
	const second = signal("b");
	let runs = 0;
	const picked = computed(() => {
		runs++;
		return useFirst.get() ? first.get() : second.get();
	});
	effect(() => {
		picked.get();
	});
	expect(runs).toBe(1);

	second.set("b2");
	expect(runs).toBe(1);

	useFirst.set(false);
	expect(runs).toBe(2);

	first.set("a2");
	expect(runs).toBe(2);
});

test("a computed stays correct after the last effect following it is disposed", () => {
	const count = signal(1);
	let runs = 0;
	const double = computed(() => {
		runs++;
		return count.get() * 2;
	});
	const dispose = effect(() => {
		double.get();
	});

	dispose();
	count.set(2);
	expect(runs).toBe(1);

	expect(double.get()).toBe(4);
	expect(runs).toBe(2);
});

test("a computed whose function throws rethrows to the reader and tries again on the next read", () => {
	const count = signal(0);
	const safe = computed(() => {
		if (count.get() === 0) throw new Error("zero");
		return 10 / count.get();
	});

	expect(() => safe.get()).toThrow("zero");
	expect(() => safe.get()).toThrow("zero");

	count.set(5);
	expect(safe.get()).toBe(2);
});

test("batch runs dependent effects once, after its function returns", () => {
	const first = signal("a");
	const second = signal("b");
	const seen = [];
	effect(() => {
		seen.push(first.get() + second.get());
	});

	batch(() => {
		first.set("A");
		second.set("B");
		expect(seen).toEqual(["ab"]);
	});

	expect(seen).toEqual(["ab", "AB"]);
});

test("nested batches flush when the outermost one returns", () => {
	const count = signal(0);
	let runs = 0;
	effect(() => {
		count.get();
		runs++;
	});

	batch(() => {
		batch(() => count.set(1));
		expect(runs).toBe(1);
		count.set(2);
	});

	expect(runs).toBe(2);
});

test("batch returns what its function returns, and reads inside it see the new values", () => {
	const count = signal(1);
	const double = computed(() => count.get() * 2);

	const result = batch(() => {
		count.set(5);
		return double.get();
	});

	expect(result).toBe(10);
});

test("a batch whose function throws still runs the effects of the writes it made", () => {
	const count = signal(0);
	const seen = [];
	effect(() => {
		seen.push(count.get());
	});

	expect(() =>
		batch(() => {
			count.set(1);
			throw new Error("stop");
		}),
	).toThrow("stop");

	expect(seen).toEqual([0, 1]);
});

test("writes made by an effect are batched until that effect finishes", () => {
	const source = signal(1);
	const first = signal(0);
	const second = signal(0);
	const seen = [];
	effect(() => {
		seen.push(`${first.get()}-${second.get()}`);
	});
	effect(() => {
		first.set(source.get());
		second.set(source.get());
	});
	expect(seen).toEqual(["0-0", "1-1"]);

	source.set(2);

	expect(seen).toEqual(["0-0", "1-1", "2-2"]);
});

test("untrack reads without subscribing and returns what its function returns", () => {
	const tracked = signal(1);
	const ignored = signal(10);
	const seen = [];
	effect(() => {
		seen.push(tracked.get() + untrack(() => ignored.get()));
	});

	ignored.set(20);
	expect(seen).toEqual([11]);

	tracked.set(2);
	expect(seen).toEqual([11, 22]);
});

test("set() inside a computed throws and says what to do instead", () => {
	const count = signal(0);
	const impure = computed(() => {
		count.set(1);
		return 1;
	});

	expect(() => impure.get()).toThrow(/^\[mantis\] set\(\) was called inside computed\(\)/);
	expect(count.get()).toBe(0);
});

test("a computed that reads itself throws instead of recursing", () => {
	const direct = computed(() => direct.get() + 1);
	expect(() => direct.get()).toThrow(/^\[mantis\] A computed\(\) reads itself/);

	const first = computed(() => second.get() + 1);
	const second = computed(() => first.get() + 1);
	expect(() => first.get()).toThrow(/^\[mantis\] A computed\(\) reads itself/);
});

test("an effect that keeps re-triggering itself throws after 100 runs in one flush", () => {
	const count = signal(0);
	let runs = 0;

	expect(() =>
		effect(() => {
			runs++;
			count.set(count.get() + 1);
		}),
	).toThrow(/^\[mantis\] An effect ran more than 100 times/);

	expect(runs).toBe(101);
});

test("an effect that writes what it reads is fine when it settles", () => {
	const count = signal(0);

	effect(() => {
		if (count.get() < 50) count.set(count.get() + 1);
	});

	expect(count.get()).toBe(50);
});

test("when effects throw during a flush the others still run and the first error is rethrown", () => {
	const count = signal(0);
	const seen = [];
	let failingRuns = 0;
	effect(() => {
		failingRuns++;
		if (count.get() === 1) throw new Error("first");
	});
	effect(() => {
		if (count.get() === 1) throw new Error("second");
	});
	effect(() => {
		seen.push(count.get());
	});

	expect(() => count.set(1)).toThrow("first");
	expect(seen).toEqual([0, 1]);

	count.set(2);
	expect(seen).toEqual([0, 1, 2]);
	expect(failingRuns).toBe(3);
});

test("effects created in a scope are disposed with it, and disposing twice is safe", () => {
	const count = signal(0);
	let runs = 0;
	const dispose = scoped(() => {
		effect(() => {
			count.get();
			runs++;
		});
		effect(() => {
			count.get();
			runs++;
		});
	});

	count.set(1);
	expect(runs).toBe(4);

	dispose();
	dispose();
	count.set(2);
	expect(runs).toBe(4);
});

test("creating an effect inside an effect or a computed throws, even inside untrack", () => {
	const message = /^\[mantis\] effect\(\) or a binding was created inside/;

	expect(() =>
		effect(() => {
			effect(() => {});
		}),
	).toThrow(message);

	const impure = computed(() => {
		effect(() => {});
		return 1;
	});
	expect(() => impure.get()).toThrow(message);

	expect(() =>
		effect(() => {
			untrack(() => effect(() => {}));
		}),
	).toThrow(message);
});

test("a scope may open inside an effect: what it creates belongs to the scope, not to the effect", () => {
	const trigger = signal(["kept"]);
	const inner = signal(0);
	let outerRuns = 0;
	let innerRuns = 0;
	// The list reads trigger inside its own effect and opens the scope there, once per key.
	const disposeScope = scoped(
		() => {
			effect(() => {
				inner.get();
				innerRuns++;
			});
		},
		() => {
			outerRuns++;
			return trigger.get();
		},
	);

	inner.set(1);
	expect([outerRuns, innerRuns]).toEqual([1, 2]);

	trigger.set(["kept"]);
	inner.set(2);
	expect([outerRuns, innerRuns]).toEqual([2, 3]);

	disposeScope();
	inner.set(3);
	expect(innerRuns).toBe(3);
});

test("when the function that opens a scope throws, what it created is disposed", () => {
	const count = signal(0);
	let runs = 0;

	expect(() =>
		scoped(() => {
			effect(() => {
				count.get();
				runs++;
			});
			throw new Error("setup failed");
		}),
	).toThrow("setup failed");

	count.set(1);
	expect(runs).toBe(1);
});
