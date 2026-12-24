# Bringing an old world into Anima Prime: REBOOT

This converts a world of the old Anima Prime system (Foundry 11) into one for **Anima Prime: REBOOT** (Foundry 14). Your old world is only read, never changed.

You need this folder, unpacked, and Foundry 14 installed on the same computer. Nothing else.

## Steps

1. **Make a backup** of your world. The converter does not write to it, but a world is worth a copy.
2. **Close Foundry.**
3. Find the folder of the old world: in Foundry's setup under _Configuration_ you see the _User Data Path_; the world is in `Data/worlds` below it.
4. **Windows:** drag the folder of the world onto `convert-world.cmd`. If Windows warns of an unknown file, choose _More info_ and _Run anyway_. **macOS and Linux:** run `sh convert-world.sh "/path/to/the/world"` in a terminal.
5. **Read the report.** It lies in `converted/<your world>`, as a page in English and one in Portuguese. The first part lists what to look at; none of it keeps the world from opening.
6. **Move the new world**, the folder whose name ends in `-reboot`, into `Data/worlds` of Foundry 14.
7. Start Foundry 14, install Anima Prime: REBOOT if it is not there, and open the new world.

To convert again, delete the folder in `converted` first.

## Good to know

- **Worlds on The Forge:** export the world there, unpack it, convert it here, and import the result. Pictures you uploaded to The Forge stay there; the report lists their addresses.
- **Modules** are not converted. Turn them off before the first start and on again one by one.
- **A world of Foundry 10 or older** has to be opened once in Foundry 11 with the old system, then closed.
- **Foundry is installed somewhere else?** Set the environment variable `FOUNDRY_PROGRAM` to the full path of its program file. Node 22 or newer works too, if you have it.
- Units that carried several sets of basic actions get one present set. To keep them all, run the program by hand with `--keep-basic-sets`:

  ```
  node program/tools/convert-world/index.mjs <old world> <empty folder> --keep-basic-sets
  ```
