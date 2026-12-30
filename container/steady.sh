#!/bin/sh
# WHAT IS DOING THE WORK DOESN'T HEAR THE ASK TO STOP.
#
# A machine is asked to stop when a new version goes live, and the ask reaches
# every program in it at once: the one that answers requests, which stays until
# its work is done (leave.mjs), and the ffmpeg in the middle of that work,
# which stops where it is. So a film being made as an update went out was lost
# (30 Dec 2026, "ffmpeg exited 255 with no output", a tenth of a second after
# "asked to stop, 1 films on").
#
# The Dockerfile puts this in front of each program that does work, under the
# program's own name. It holds the ask back from it, and becomes it: the same
# process, so stopping it on purpose, which is SIGKILL, works as it did.
name="${0##*/}"
case "$name" in
  python) real=/opt/venv/bin/python ;;
  *) real="/usr/bin/$name" ;;
esac
exec env --block-signal=TERM --block-signal=INT "${STEADY_REAL:-$real}" "$@"
