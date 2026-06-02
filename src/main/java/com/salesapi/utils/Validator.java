package com.salesapi.utils;

import java.math.BigDecimal;

public class Validator {

    public static ValidationResult validateName(Object value) {
        if (value == null) {
            return ValidationResult.fail("Missing required field: name");
        }
        if (!(value instanceof String str)) {
            return ValidationResult.fail("name must be a non-empty string");
        }
        String trimmed = str.trim();
        if (trimmed.isEmpty()) {
            return ValidationResult.fail("name must be a non-empty string");
        }
        if (trimmed.length() > 200) {
            return ValidationResult.fail("name must be a non-empty string");
        }
        return ValidationResult.ok();
    }

    public static ValidationResult validatePrice(Object value) {
        if (value == null) {
            return ValidationResult.fail("Missing required field: price");
        }
        try {
            if (!(value instanceof Number)) {
                return ValidationResult.fail("price must be a positive number with up to 2 decimal places");
            }
            BigDecimal bd = BigDecimal.valueOf(((Number) value).doubleValue());
            BigDecimal stripped = bd.stripTrailingZeros();
            if (stripped.scale() > 2) {
                return ValidationResult.fail("price must be a positive number with up to 2 decimal places");
            }
            if (bd.compareTo(new BigDecimal("0.01")) < 0) {
                return ValidationResult.fail("price must be a positive number with up to 2 decimal places");
            }
            if (bd.compareTo(new BigDecimal("999999999.99")) > 0) {
                return ValidationResult.fail("price must be a positive number with up to 2 decimal places");
            }
        } catch (NumberFormatException e) {
            return ValidationResult.fail("price must be a positive number with up to 2 decimal places");
        }
        return ValidationResult.ok();
    }

    public static ValidationResult validateStock(Object value) {
        if (value == null) {
            return ValidationResult.fail("Missing required field: stock");
        }
        if (!(value instanceof Number)) {
            return ValidationResult.fail("stock must be a non-negative integer not exceeding 999999");
        }
        double d = ((Number) value).doubleValue();
        if (d != Math.floor(d) || Double.isInfinite(d)) {
            return ValidationResult.fail("stock must be a non-negative integer not exceeding 999999");
        }
        long lv = (long) d;
        if (lv < 0 || lv > 999999) {
            return ValidationResult.fail("stock must be a non-negative integer not exceeding 999999");
        }
        return ValidationResult.ok();
    }

    public static ValidationResult validateQuantity(Object value) {
        if (value == null) {
            return ValidationResult.fail("Missing required field: quantity");
        }
        if (!(value instanceof Number)) {
            return ValidationResult.fail("quantity must be a positive integer not exceeding 9999");
        }
        double d = ((Number) value).doubleValue();
        if (d != Math.floor(d) || Double.isInfinite(d)) {
            return ValidationResult.fail("quantity must be a positive integer not exceeding 9999");
        }
        long lv = (long) d;
        if (lv < 1 || lv > 9999) {
            return ValidationResult.fail("quantity must be a positive integer not exceeding 9999");
        }
        return ValidationResult.ok();
    }

    public static ValidationResult validateUnitPrice(Object value) {
        if (value == null) {
            return ValidationResult.fail("Missing required field: unitPrice");
        }
        try {
            if (!(value instanceof Number)) {
                return ValidationResult.fail("unitPrice must be a positive number with up to 2 decimal places");
            }
            BigDecimal bd = BigDecimal.valueOf(((Number) value).doubleValue());
            BigDecimal stripped = bd.stripTrailingZeros();
            if (stripped.scale() > 2) {
                return ValidationResult.fail("unitPrice must be a positive number with up to 2 decimal places");
            }
            if (bd.compareTo(new BigDecimal("0.01")) < 0) {
                return ValidationResult.fail("unitPrice must be a positive number with up to 2 decimal places");
            }
            if (bd.compareTo(new BigDecimal("999999999.99")) > 0) {
                return ValidationResult.fail("unitPrice must be a positive number with up to 2 decimal places");
            }
        } catch (NumberFormatException e) {
            return ValidationResult.fail("unitPrice must be a positive number with up to 2 decimal places");
        }
        return ValidationResult.ok();
    }

    public static ValidationResult validateProductId(Object value) {
        if (value == null) {
            return ValidationResult.fail("Missing required field: productId");
        }
        if (!(value instanceof String str) || str.isEmpty()) {
            return ValidationResult.fail("Missing required field: productId");
        }
        return ValidationResult.ok();
    }
}
