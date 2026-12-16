.PHONY: all apk

all: node_modules/.package-lock.json
	npm run quest

apk: node_modules/.package-lock.json
	npm run build -- --mode metavr --outDir dist-metavr/web
	# Check the compiled headset bundle separately from browser-only sources.
	cp iwsdk.config.json package.json dist-metavr/
	./node_modules/.bin/iwer-native pack --project dist-metavr --dist web --release --strict --out dist-metavr/Riftline.apk

node_modules/.package-lock.json: package.json package-lock.json
	npm ci
