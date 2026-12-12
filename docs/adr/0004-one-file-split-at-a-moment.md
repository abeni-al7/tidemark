# 0004: One file can be split at a moment, and the moment can be dragged

## Context

Often there are no separate before and after files: there is one log from a service that was deployed at some point in it. People also rarely know the exact second the new version started taking traffic.

## Decision

A single file is split at a moment. With no moment given, Tidemark reads the file once for its time range, starts at the middle, and the user drags the change rule to the deploy. While dragging, the worker re-counts each pattern from the line times it already holds and the list re-times live. On release the file is read again with the new split, so slot values, examples and kept lines are right for each side.

## Consequences

- Dragging is instant even on large files, because the preview is a pass over two typed arrays.
- The preview cannot see slot values, so a "new values" pattern keeps its mark during the drag and the inspector says the values update on release.
- A file without timestamps cannot be split; the page says so and suggests two files.
- Reading twice costs time on big files. The progress bar counts both reads.
