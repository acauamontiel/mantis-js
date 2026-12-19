# The comparison behind the landing page

The same task list in Mantis (`mantis/`), React (`react/`) and Vue (`vue/`): same elements, same behaviour.
`site/index.html` shows these files and cites what the two scripts print. To measure again, in the container:

    (cd site/compare/react && npm install && npm run build)
    (cd site/compare/vue && npm install && npm run build)
    node site/compare/measure.js    # files, bytes a browser downloads, packages installed
    node site/compare/bench.js      # script time, six actions on 1,000 tasks, memory: medians of 25 runs

React and Vue are installed only here, never in the repository's own `package.json`. Token counts on the page
come from a tokenizer that is not a dependency: count again with any, and compare the ratios.
The API references are the Markdown files as written: `docs/api.md` here, `src/content/reference/react` and
`react-dom` of `reactjs/react.dev` at `3d9862b` (91 files), and `src/api` of `vuejs/docs` at `f66b582` (29 files).
A change to a file here changes what the page shows: measure again and update the numbers in `site/index.html`.
