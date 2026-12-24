# Notes

I want to save short notes from the terminal and list them later.

- `notes add <text>` saves a note and prints its id.
- `notes list` prints all notes, oldest first, one note per line.
- A note without text is refused.

A small service keeps the notes. The command line tool talks to it over HTTP, and never reads its data in another way.
