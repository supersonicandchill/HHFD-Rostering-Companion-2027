# Going back to the previous build

The site is built from `main` on every push. To go back, add new commits that undo the last build, then push. Nothing is erased, so you can also go forward again.

Before deploying a new build, mark where you are now (this is the build that is live):

    cd ~/Desktop/HHFD-Rostering-Companion-2027
    git tag -f before-iter11 HEAD
    git push origin before-iter11

To go back to that build:

    cd ~/Desktop/HHFD-Rostering-Companion-2027
    git revert --no-edit before-iter11..HEAD
    git push
    gh run watch

To go forward again, undo the undo: `git revert --no-edit HEAD~N..HEAD` where N is the number of commits the revert made (it prints them), then push.

Saved data on each device and in the shared project is not touched either way. The seat marks (Trade / OT / Swap) are stored inside each day; the previous build ignores them.
