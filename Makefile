JAR := target/serverless-sales-api-1.0.0.jar

.PHONY: package-function build-RegisterProductFunction build-RegisterSaleFunction build-SearchProductFunction build-GetSalesFunction

package-function:
	mvn clean package -DskipTests
	mkdir -p "$(ARTIFACTS_DIR)"
	cp "$(JAR)" "$(ARTIFACTS_DIR)/"

build-RegisterProductFunction: package-function

build-RegisterSaleFunction: package-function

build-SearchProductFunction: package-function

build-GetSalesFunction: package-function
