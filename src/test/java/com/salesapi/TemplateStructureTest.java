package com.salesapi;

import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;
import org.yaml.snakeyaml.LoaderOptions;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class TemplateStructureTest {

    @SuppressWarnings("unchecked")
    private Map<String, Object> template() throws Exception {
        String rawYaml = Files.readString(Path.of("template.yaml"))
                .replaceAll("!Ref\\s+([^\\n\\],}]+)", "\"Ref $1\"")
                .replaceAll("!GetAtt\\s+([^\\n\\],}]+)", "\"GetAtt $1\"")
                .replaceAll("!Sub\\s+'([^']+)'", "\"Sub $1\"");
        return new Yaml(new SafeConstructor(new LoaderOptions())).load(rawYaml);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> resource(Map<String, Object> template, String name) {
        Map<String, Object> resources = (Map<String, Object>) template.get("Resources");
        assertNotNull(resources, "template must define Resources");
        assertTrue(resources.containsKey(name), "missing resource: " + name);
        return (Map<String, Object>) resources.get(name);
    }

    @Test
    @SuppressWarnings("unchecked")
    void definesExplicitHttpApiWithCorsAndAllRoutesAttachToIt() throws Exception {
        Map<String, Object> template = template();

        Map<String, Object> api = resource(template, "SalesHttpApi");
        assertEquals("AWS::Serverless::HttpApi", api.get("Type"));
        Map<String, Object> apiProps = (Map<String, Object>) api.get("Properties");
        Map<String, Object> cors = (Map<String, Object>) apiProps.get("CorsConfiguration");
        assertEquals(List.of("*"), cors.get("AllowOrigins"));
        assertEquals(List.of("GET", "POST", "OPTIONS"), cors.get("AllowMethods"));
        assertEquals(List.of("Content-Type", "Authorization"), cors.get("AllowHeaders"));

        assertRoute(template, "RegisterProductFunction", "ProductsApi", "/products", "POST");
        assertRoute(template, "RegisterSaleFunction", "SalesApi", "/sales", "POST");
        assertRoute(template, "SearchProductFunction", "SearchProductsApi", "/products/search", "GET");
    }

    @Test
    @SuppressWarnings("unchecked")
    void definesTablesRoleEnvironmentVariablesAndApiOutput() throws Exception {
        Map<String, Object> template = template();

        Map<String, Object> productsTable = resource(template, "ProductsTable");
        Map<String, Object> productProps = (Map<String, Object>) productsTable.get("Properties");
        assertEquals("PAY_PER_REQUEST", productProps.get("BillingMode"));
        assertEquals(List.of(Map.of("AttributeName", "productId", "KeyType", "HASH")), productProps.get("KeySchema"));

        Map<String, Object> salesTable = resource(template, "SalesTable");
        Map<String, Object> salesProps = (Map<String, Object>) salesTable.get("Properties");
        assertEquals("PAY_PER_REQUEST", salesProps.get("BillingMode"));
        assertEquals(List.of(Map.of("AttributeName", "saleId", "KeyType", "HASH")), salesProps.get("KeySchema"));

        Map<String, Object> role = resource(template, "LambdaExecutionRole");
        Map<String, Object> roleProps = (Map<String, Object>) role.get("Properties");
        List<Map<String, Object>> policies = (List<Map<String, Object>>) roleProps.get("Policies");
        Map<String, Object> policyDocument = (Map<String, Object>) policies.get(0).get("PolicyDocument");
        List<Map<String, Object>> statements = (List<Map<String, Object>>) policyDocument.get("Statement");
        assertEquals(List.of("dynamodb:PutItem", "dynamodb:GetItem", "dynamodb:Query", "dynamodb:Scan"),
                statements.get(0).get("Action"));

        assertEnvironment(template, "RegisterProductFunction", "PRODUCTS_TABLE_NAME", "Ref ProductsTable");
        assertEnvironment(template, "SearchProductFunction", "PRODUCTS_TABLE_NAME", "Ref ProductsTable");
        assertEnvironment(template, "RegisterSaleFunction", "SALES_TABLE_NAME", "Ref SalesTable");

        Map<String, Object> outputs = (Map<String, Object>) template.get("Outputs");
        assertTrue(outputs.containsKey("ApiBaseUrl"));
    }

    @SuppressWarnings("unchecked")
    private void assertRoute(Map<String, Object> template, String function, String eventName, String path, String method) {
        Map<String, Object> resource = resource(template, function);
        Map<String, Object> props = (Map<String, Object>) resource.get("Properties");
        Map<String, Object> events = (Map<String, Object>) props.get("Events");
        Map<String, Object> event = (Map<String, Object>) events.get(eventName);
        Map<String, Object> eventProps = (Map<String, Object>) event.get("Properties");
        assertEquals("Ref SalesHttpApi", eventProps.get("ApiId"));
        assertEquals(path, eventProps.get("Path"));
        assertEquals(method, eventProps.get("Method"));

        Map<String, Object> functionResource = resource(template, function);
        Map<String, Object> functionProps = (Map<String, Object>) functionResource.get("Properties");
        assertEquals(".", functionProps.get("CodeUri"));
        Map<String, Object> metadata = (Map<String, Object>) functionResource.get("Metadata");
        assertEquals("makefile", metadata.get("BuildMethod"));
    }

    @SuppressWarnings("unchecked")
    private void assertEnvironment(Map<String, Object> template, String function, String variable, String value) {
        Map<String, Object> resource = resource(template, function);
        Map<String, Object> props = (Map<String, Object>) resource.get("Properties");
        Map<String, Object> environment = (Map<String, Object>) props.get("Environment");
        Map<String, Object> variables = (Map<String, Object>) environment.get("Variables");
        assertEquals(value, variables.get(variable));
    }
}
