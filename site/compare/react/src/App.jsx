import { useState } from "react";

let next = 1;
const create = (titles) => titles.map((title) => ({ id: next++, title, done: false }));

export function App() {
	const [tasks, setTasks] = useState([]);

	function add(titles) {
		const added = create(titles);
		setTasks((current) => [...current, ...added]);
	}

	function submit(event) {
		event.preventDefault();
		add([new FormData(event.currentTarget).get("title")]);
		event.currentTarget.reset();
	}

	return (
		<>
			<form onSubmit={submit}>
				<label htmlFor="task-title">New task</label>
				<input id="task-title" name="title" required autoComplete="off" />
				<button type="submit">Add</button>
			</form>
			<ul>
				{tasks.map((task) => (
					<li key={task.id} className={task.done ? "is-done" : undefined}>
						<label>
							<input
								type="checkbox"
								checked={task.done}
								onChange={(event) => {
									const done = event.target.checked;
									setTasks((current) => current.map((other) => (other.id === task.id ? { ...other, done } : other)));
								}}
							/>{" "}
							<span>{task.title}</span>
						</label>
						<button
							type="button"
							aria-label={`Remove ${task.title}`}
							onClick={() => setTasks((current) => current.filter((other) => other.id !== task.id))}
						>
							Remove
						</button>
					</li>
				))}
			</ul>
			<p>
				<output>{tasks.filter((task) => !task.done).length}</output> left
			</p>
			<button type="button" onClick={() => add(Array.from({ length: 1000 }, (_, index) => `Task ${index + 1}`))}>
				Add 1,000
			</button>
			<button type="button" onClick={() => setTasks((current) => current.map((task) => ({ ...task, done: true })))}>
				Complete all
			</button>
			<button type="button" onClick={() => setTasks((current) => current.filter((task) => !task.done))}>
				Clear completed
			</button>
		</>
	);
}
