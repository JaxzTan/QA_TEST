.PHONY: install test report test-report

# Install the e2e suite's deps + Chromium binary
install:
	cd playwright && npm install && npx playwright install chromium

# Run the Playwright suite against the live GSC site
test:
	cd playwright && npm test

# Open the last HTML report in a browser
report:
	cd playwright && npm run report

# Run the suite, then open the report (report opens even if tests fail)
test-report:
	$(MAKE) test || true
	$(MAKE) report
