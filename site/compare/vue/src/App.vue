<script setup>
import { computed, ref } from "vue";

let next = 1;
const tasks = ref([]);
const left = computed(() => tasks.value.filter((task) => !task.done).length);

function add(titles) {
	tasks.value.push(...titles.map((title) => ({ id: next++, title, done: false })));
}

function complete() {
	for (const task of tasks.value) task.done = true;
}

function submit(event) {
	add([new FormData(event.target).get("title")]);
	event.target.reset();
}
</script>

<template>
	<form @submit.prevent="submit">
		<label for="task-title">New task</label>
		<input id="task-title" name="title" required autocomplete="off" />
		<button type="submit">Add</button>
	</form>
	<ul>
		<li v-for="task in tasks" :key="task.id" :class="{ 'is-done': task.done }">
			<label><input v-model="task.done" type="checkbox" /> <span>{{ task.title }}</span></label>
			<button type="button" :aria-label="`Remove ${task.title}`" @click="tasks = tasks.filter((other) => other !== task)">
				Remove
			</button>
		</li>
	</ul>
	<p><output>{{ left }}</output> left</p>
	<button type="button" @click="add(Array.from({ length: 1000 }, (_, index) => `Task ${index + 1}`))">Add 1,000</button>
	<button type="button" @click="complete">Complete all</button>
	<button type="button" @click="tasks = tasks.filter((task) => !task.done)">Clear completed</button>
</template>
