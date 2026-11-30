#!/bin/sh
# Download a txv.sh script, check its attestation, then run it
#
#   curl -fsSL txv.sh/verify | sh -s -- <name> [args...]
#
# The attestation must come from this repo's CI on main, on a GitHub-hosted
# runner. Uses gh if installed, else `mise x gh`. gh must be signed in
# (`gh auth login`) to query attestations.
#
# Everything is inside main() so sh has read the whole file before anything
# runs: the script being run can't read the rest of this one from the pipe.
set -eu

gh_() {
    if command -v gh >/dev/null 2>&1; then
        gh "$@"
    else
        mise x gh -- gh "$@"
    fi
}

main() {
    repo=taraxvoid/txv.sh
    base=${TXV_BASE:-https://txv.sh}

    if [ $# -lt 1 ]; then
        echo "usage: curl -fsSL txv.sh/verify | sh -s -- <name> [args...]" >&2
        exit 2
    fi
    name=$1
    shift
    case $name in
    '' | *[!a-z0-9-]*)
        echo "txv.sh: bad script name: $name" >&2
        exit 2
        ;;
    esac
    if ! command -v gh >/dev/null 2>&1 && ! command -v mise >/dev/null 2>&1; then
        echo "txv.sh: verifying needs gh (https://cli.github.com) or mise (https://mise.jdx.dev)" >&2
        exit 1
    fi
    # gh before 2.102.0 matches --signer-workflow by prefix and --source-ref
    # without case, so it can accept attestations this check should reject.
    # Only a version that parses and passes gets through: a failed test falls
    # into the refusal.
    ver=$(gh_ --version | sed -n '1s/^gh version \([0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\).*/\1/p')
    major=${ver%%.*}
    minor=${ver#*.}
    minor=${minor%%.*}
    if [ -n "$ver" ] && { [ "$major" -gt 2 ] ||
        { [ "$major" -eq 2 ] && [ "$minor" -ge 102 ]; }; }; then
        :
    else
        echo "txv.sh: needs gh 2.102.0+ (found ${ver:-unknown}): https://cli.github.com" >&2
        exit 1
    fi

    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    file="$tmp/$name.sh"
    curl -fsSL "$base/$name" -o "$file"

    gh_ attestation verify "$file" \
        --repo "$repo" \
        --source-ref refs/heads/main \
        --signer-workflow "$repo/.github/workflows/ci.yml" \
        --deny-self-hosted-runners >&2

    sh "$file" "$@"
}

main "$@"
