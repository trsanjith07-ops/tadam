INSERT INTO ops.stations (station_code,name,city,region,kind,address,opens,closes,map_x,map_y) VALUES
('SCS','Chennai Sort Centre','Chennai','South','sort_centre','Sort centre, Chennai','00:00','23:59',610,780),
('SNG','Nagpur Sort Centre','Nagpur','West','sort_centre','Sort centre, Nagpur','00:00','23:59',430,470),
('GDY','Guindy','Chennai','South','station','Guindy, Chennai','08:00','20:00',560,850),
('VLC','Velachery','Chennai','South','station','Velachery, Chennai','08:00','20:00',590,880),
('ANN','Anna Nagar','Chennai','South','station','Anna Nagar, Chennai','08:00','21:00',545,815),
('PLM','Peelamedu','Coimbatore','South','station','Peelamedu, Coimbatore','08:30','20:00',370,950),
('KKN','KK Nagar','Madurai','South','station','KK Nagar, Madurai','08:30','19:30',440,1020),
('KOR','Koramangala','Bengaluru','South','station','Koramangala, Bengaluru','08:00','21:00',410,850),
('HEB','Hebbal','Bengaluru','South','station','Hebbal, Bengaluru','08:00','20:00',400,815),
('KUK','Kukatpally','Hyderabad','South','station','Kukatpally, Hyderabad','08:00','20:30',460,640),
('EDP','Edappally','Kochi','South','station','Edappally, Kochi','08:30','20:00',335,1015),
('AND','Andheri','Mumbai','West','station','Andheri, Mumbai','08:00','21:00',170,560),
('KTH','Kothrud','Pune','West','station','Kothrud, Pune','08:30','20:00',235,605),
('OKH','Okhla','Delhi','North','station','Okhla, Delhi','08:00','20:30',400,140);

INSERT INTO ops.services VALUES
('SUNRISE','Sunrise',1,15900,2500),('DAY','Day',1,9900,1800),('SAVER','Saver',3,5900,1200);

INSERT INTO ops.delivery_promises
SELECT s.station_code, v.code, v.t FROM ops.stations s
CROSS JOIN (VALUES ('SUNRISE',TIME '10:30'),('DAY',TIME '14:00'),('SAVER',TIME '20:00')) v(code,t)
WHERE s.kind='station';

INSERT INTO pipeline.steps VALUES
('clean_scans',1,'Keeps one copy of every scan. Scanners sometimes send the same scan twice.'),
('parcel_journeys',2,'Puts the scans of each parcel on one row, from pickup to delivery.'),
('parcel_promises',3,'Finds the promised delivery time for each delivered parcel.'),
('delivery_results',4,'Compares the delivery time with the promise.'),
('daily_on_time',5,'Counts parcels, on-time and late deliveries for each day.');
