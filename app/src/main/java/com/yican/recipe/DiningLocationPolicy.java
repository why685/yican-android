package com.yican.recipe;

/** Local conversion only: nearby location is not uploaded to the AI or a server. */
final class DiningLocationPolicy {
    private static final double A = 6378245.0;
    private static final double EE = 0.00669342162296594323;
    private DiningLocationPolicy() {}

    static double[] toGcj02(double latitude, double longitude) {
        if (!DiningMapPolicy.isCoordinate(latitude, longitude)) throw new IllegalArgumentException("Invalid location");
        if (longitude < 72.004 || longitude > 137.8347 || latitude < 0.8293 || latitude > 55.8271) return new double[]{latitude, longitude};
        double x = longitude - 105.0, y = latitude - 35.0;
        double dLat = -100 + 2*x + 3*y + .2*y*y + .1*x*y + .2*Math.sqrt(Math.abs(x));
        dLat += (20*Math.sin(6*x*Math.PI) + 20*Math.sin(2*x*Math.PI))*2/3;
        dLat += (20*Math.sin(y*Math.PI) + 40*Math.sin(y/3*Math.PI))*2/3;
        dLat += (160*Math.sin(y/12*Math.PI) + 320*Math.sin(y*Math.PI/30))*2/3;
        double dLng = 300 + x + 2*y + .1*x*x + .1*x*y + .1*Math.sqrt(Math.abs(x));
        dLng += (20*Math.sin(6*x*Math.PI) + 20*Math.sin(2*x*Math.PI))*2/3;
        dLng += (20*Math.sin(x*Math.PI) + 40*Math.sin(x/3*Math.PI))*2/3;
        dLng += (150*Math.sin(x/12*Math.PI) + 300*Math.sin(x/30*Math.PI))*2/3;
        double rad = latitude / 180 * Math.PI, sin = Math.sin(rad), magic = 1 - EE*sin*sin;
        double sqrt = Math.sqrt(magic);
        return new double[]{latitude + dLat*180/((A*(1-EE))/(magic*sqrt)*Math.PI),
                longitude + dLng*180/(A/sqrt*Math.cos(rad)*Math.PI)};
    }
}
