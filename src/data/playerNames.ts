import { pick } from '../utils/helpers';

export const FIRST_NAMES_BY_REGION: Record<string, string[]> = {
  british: [
    'Liam', 'Noah', 'Oliver', 'Harry', 'Jack', 'George', 'Charlie', 'Jacob', 'Alfie', 'Oscar',
    'Leo', 'Arthur', 'Archie', 'Theo', 'Freddie', 'Henry', 'Thomas', 'Edward', 'James', 'William',
    'Callum', 'Connor', 'Declan', 'Finlay', 'Owen', 'Mason', 'Ethan', 'Logan', 'Lucas', 'Harrison',
    'Sebastian', 'Jude', 'Cole', 'Reece', 'Trent', 'Marcus', 'Bukayo', 'Phil', 'Harvey', 'Lewis',
    'Kieran', 'Sean', 'Ryan', 'Scott', 'Jamie', 'Aaron', 'Luke', 'Ben', 'Sam', 'Tom',
    'Ross', 'Craig', 'Stuart', 'Alistair', 'Fraser', 'Rory', 'Dylan', 'Gareth', 'Morgan', 'Ellis',
    'Toby', 'Max', 'Isaac', 'Nathan', 'Caleb', 'Ewan', 'Gavin', 'Callum', 'Bryn', 'Rhys',
    'Ciaran', 'Niall', 'Patrick', 'Callum', 'Dominic', 'Kobe', 'Callum', 'Ruairi', 'Euan', 'Hamish',
  ],
  spanish: [
    'Mateo', 'Lucas', 'Hugo', 'Martín', 'Daniel', 'Pablo', 'Alejandro', 'Álvaro', 'Adrián', 'David',
    'Diego', 'Javier', 'Carlos', 'Sergio', 'Iker', 'Unai', 'Gavi', 'Pedri', 'Lamine', 'Ferran',
    'Rodrigo', 'Marco', 'Nicolás', 'Gabriel', 'Iván', 'Rubén', 'Raúl', 'Óscar', 'Marc', 'Pau',
    'Santiago', 'Matías', 'Sebastián', 'Emiliano', 'Joaquín', 'Lautaro', 'Julián', 'Enzo', 'Alexis', 'Thiago',
    'Facundo', 'Franco', 'Nahuel', 'Tomás', 'Ignacio', 'Valentín', 'Andrés', 'Camilo', 'Luis', 'Eduardo',
    'Aitor', 'Mikel', 'Yeremy', 'Oihan', 'Nico', 'Gorka', 'Brais', 'Álex', 'César', 'Borja',
    'Cristian', 'Ramiro', 'Agustín', 'Federico', 'Leandro', 'Gonzalo', 'Esteban', 'Mauricio', 'Darwin', 'Ronald',
  ],
  french: [
    'Kylian', 'Antoine', 'Ousmane', 'Théo', 'Lucas', 'Hugo', 'Raphaël', 'Léo', 'Gabriel', 'Louis',
    'Jules', 'Arthur', 'Maël', 'Noah', 'Adam', 'Ethan', 'Paul', 'Nathan', 'Tom', 'Sacha',
    'Enzo', 'Mathis', 'Clément', 'Romain', 'Maxime', 'Alexandre', 'Julien', 'Baptiste', 'Valentin', 'Corentin',
    'Eduardo', 'Aurélien', 'Youssouf', 'Ibrahima', 'Moussa', 'Ismaël', 'Amadou', 'Cheikh', 'Sadio', 'Kalidou',
    'Achraf', 'Hakim', 'Sofyan', 'Youssef', 'Bilal', 'Nabil', 'Riyad', 'Karim', 'Idrissa', 'Pape',
    'Warren', 'Désiré', 'Bradley', 'Rayan', 'Khephren', 'Matteo', 'Loïc', 'Benoît', 'Rémi', 'Quentin',
    'Sébastien', 'Florian', 'Gaël', 'Cédric', 'Bastien', 'Adrien', 'Thibaut', 'Yannick', 'Axel', 'Gautier',
  ],
  italian: [
    'Leonardo', 'Francesco', 'Alessandro', 'Lorenzo', 'Mattia', 'Andrea', 'Gabriele', 'Matteo', 'Tommaso', 'Riccardo',
    'Federico', 'Nicolò', 'Davide', 'Giuseppe', 'Marco', 'Luca', 'Simone', 'Stefano', 'Edoardo', 'Filippo',
    'Giacomo', 'Giovanni', 'Pietro', 'Samuele', 'Christian', 'Emanuele', 'Alessio', 'Daniele', 'Michele', 'Gianluca',
    'Gianluigi', 'Sandro', 'Manuel', 'Domenico', 'Ciro', 'Raffaele', 'Salvatore', 'Antonio', 'Vincenzo', 'Fabio',
    'Claudio', 'Alberto', 'Enrico', 'Massimo', 'Giorgio', 'Roberto', 'Paolo', 'Mauro', 'Valerio', 'Damiano',
    'Niccolò', 'Giacinto', 'Carmine', 'Flavio', 'Mirko', 'Fabrizio', 'Ivan', 'Diego', 'Pasquale', 'Sergio',
  ],
  german: [
    'Lukas', 'Jonas', 'Felix', 'Leon', 'Paul', 'Finn', 'Noah', 'Elias', 'Ben', 'Maximilian',
    'Julian', 'Tim', 'Moritz', 'Niklas', 'Jan', 'Philipp', 'Kai', 'Florian', 'Jamal', 'Joshua',
    'Thomas', 'Matthias', 'Stefan', 'Tobias', 'Bastian', 'Marco', 'Kevin', 'Robin', 'Pascal', 'Nico',
    'Marcel', 'Fabian', 'Dominik', 'Christoph', 'Konrad', 'David', 'Luka', 'Benjamin', 'Timo', 'Serge',
    'Lennart', 'Henrik', 'Sven', 'Bastian', 'Jannik', 'Malte', 'Simon', 'Sebastian', 'Patrick', 'Alexander',
    'Anton', 'Max', 'Kilian', 'Benedikt', 'Lorenz', 'Marius', 'Yannick', 'Steffen', 'Holger', 'Lothar',
  ],
  dutch_belgian: [
    'Daan', 'Sem', 'Milan', 'Levi', 'Luuk', 'Bram', 'Jesse', 'Lars', 'Stijn', 'Thijs',
    'Sven', 'Ruben', 'Timo', 'Koen', 'Niels', 'Jeroen', 'Wouter', 'Bas', 'Joost', 'Matthijs',
    'Virgil', 'Frenkie', 'Cody', 'Memphis', 'Denzel', 'Jurriën', 'Xavi', 'Tijjani', 'Teun', 'Micky',
    'Romelu', 'Kevin', 'Thibaut', 'Youri', 'Amadou', 'Jérémy', 'Leandro', 'Arthur', 'Loïs', 'Charles',
    'Quinten', 'Mats', 'Bart', 'Noa', 'Brian', 'Ian', 'Joshua', 'Kenneth', 'Jorrel', 'Lutsharel',
    'Kobe', 'Zeno', 'Maxim', 'Arne', 'Aster', 'Yari', 'Wout', 'Hans', 'Jan', 'Simon',
  ],
  portuguese_brazilian: [
    'João', 'Pedro', 'Gabriel', 'Lucas', 'Matheus', 'Rafael', 'Bruno', 'Diogo', 'Tiago', 'Rúben',
    'Bernardo', 'Gonçalo', 'Vítor', 'Nuno', 'André', 'Filipe', 'Ricardo', 'Miguel', 'Duarte', 'Tomás',
    'Vinícius', 'Rodrygo', 'Endrick', 'Estêvão', 'Raphinha', 'Alisson', 'Ederson', 'Marquinhos', 'Danilo', 'Casemiro',
    'Caetano', 'Caio', 'Igor', 'Murilo', 'Breno', 'Gustavo', 'Henrique', 'Felipe', 'Cauã', 'Luan',
    'Rodrigo', 'Francisco', 'Afonso', 'Henrique', 'Mateus', 'Guilherme', 'Leonardo', 'Eduardo', 'Marcelo', 'Thiago',
    'Sávio', 'Yuri', 'Kauã', 'Vitor', 'Léo', 'Danilo', 'Otávio', 'Renato', 'Fábio', 'César',
  ],
  nordic_eastern: [
    'Erling', 'Martin', 'Alexander', 'Emil', 'Viktor', 'Dejan', 'Zlatan', 'Mikkel', 'Kasper', 'Rasmus',
    'Christian', 'Joakim', 'Sander', 'Henrik', 'Magnus', 'Andreas', 'Filip', 'Jakob', 'Oskar', 'Elias',
    'Luka', 'Mateo', 'Joško', 'Ivan', 'Marcelo', 'Robert', 'Piotr', 'Jan', 'Jakub', 'Tomasz',
    'Dušan', 'Sergej', 'Aleksandar', 'Nikola', 'Dominik', 'Andriy', 'Mykhailo', 'Oleksandr', 'Artem', 'Georgiy',
    'Sverre', 'Morten', 'Joachim', 'Gustav', 'Axel', 'Isak', 'Hugo', 'Lovro', 'Borna', 'Josip',
    'Matej', 'Marek', 'Patrik', 'Ondřej', 'Tomáš', 'Vladimír', 'Răzvan', 'Nicolae', 'Radu', 'Kiril',
  ],
  asian_mena: [
    'Kaoru', 'Takefusa', 'Koji', 'Kenji', 'Takumi', 'Wataru', 'Ritsu', 'Ao', 'Ayase', 'Daizen',
    'Heung-Min', 'Min-Jae', 'Kang-In', 'Hee-Chan', 'Jae-Sung', 'Salem', 'Salman', 'Firas', 'Hassan', 'Saud',
    'Mohamed', 'Omar', 'Tarek', 'Mahmoud', 'Mostafa', 'Mehdi', 'Sardar', 'Alireza', 'Ali', 'Akram',
    'Sunil', 'Sandesh', 'Anirudh', 'Lallianzuala', 'Brandon', 'Arda', 'Hakan', 'Kenan', 'Ferdi', 'Orkun',
    'Junya', 'Kyogo', 'Reo', 'Yuki', 'Hidemasa', 'Young-Woo', 'Seung-Ho', 'Karim', 'Ziyad', 'Yasser',
    'Kerem', 'Barış', 'Yusuf', 'İsmail', 'Mert', 'Wei', 'Lei', 'Yuning', 'Tarek', 'Rami',
  ],
  african: [
    'Victor', 'Ademola', 'Wilfred', 'Alex', 'Samuel', 'Kelechi', 'Taiwo', 'Ola', 'Frank', 'Chukwueze',
    'Mohammed', 'Thomas', 'Inaki', 'Jordan', 'Andre', 'Tariq', 'Antoine', 'Ernest', 'Kudus', 'Sulemana',
    'Serhou', 'Naby', 'Issiaga', 'Amadou', 'Yves', 'Simon', 'Franck', 'Nicolas', 'Sébastien', 'Evan',
    'Bryan', 'Andre-Frank', 'Vincent', 'Eric', 'Karl', 'Percy', 'Lyle', 'Themba', 'Teboho', 'Ronwen',
  ],
  american: [
    'Christian', 'Weston', 'Tyler', 'Gio', 'Folarin', 'Antonee', 'Yunus', 'Brenden', 'Ricardo', 'Malik',
    'Tim', 'Matt', 'Walker', 'Sergiño', 'Tanner', 'Paxten', 'Cavan', 'Alphonso', 'Jonathan', 'Stephen',
    'Cyle', 'Tajon', 'Alistair', 'Santiago', 'Hirving', 'Raúl', 'Edson', 'César', 'Johan', 'Orbelín',
    'Diego', 'Brandon', 'Johnny', 'Chris', 'Joe', 'Miles', 'Mark', 'Ismaël', 'Liam', 'Richie',
    'Julián', 'Marcel', 'Erick', 'Luis', 'Alexis', 'Uriel', 'Roberto', 'Kevin', 'Chucky', 'Jesús',
  ],
};

export const LAST_NAMES_BY_REGION: Record<string, string[]> = {
  british: [
    'Smith', 'Jones', 'Williams', 'Taylor', 'Brown', 'Davies', 'Evans', 'Wilson', 'Thomas', 'Roberts',
    'Johnson', 'Lewis', 'Walker', 'Robinson', 'Wood', 'Thompson', 'White', 'Watson', 'Jackson', 'Wright',
    'Green', 'Harris', 'Cooper', 'King', 'Lee', 'Martin', 'Clarke', 'James', 'Morgan', 'Hughes',
    'Edwards', 'Hill', 'Moore', 'Clark', 'Harrison', 'Scott', 'Young', 'Morris', 'Hall', 'Ward',
    'Turner', 'Carter', 'Phillips', 'Mitchell', 'Patel', 'Adams', 'Campbell', 'Anderson', 'Allen', 'Cook',
    'Rice', 'Saka', 'Bellingham', 'Foden', 'Palmer', 'Watkins', 'Bowen', 'Gallagher', 'Gordon', 'Maddison',
    'McGinn', 'Robertson', 'Tierney', 'McTominay', 'Bale', 'Ramsey', 'Brennan', 'Doherty', 'Ferguson', 'Kelleher',
    'Eze', 'Guehi', 'Mainoo', 'Wharton', 'Konsa', 'Solanke', 'Rogers', 'Madueke', 'Colwill', 'Branthwaite',
  ],
  spanish: [
    'García', 'Rodríguez', 'González', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Martín',
    'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez', 'Romero', 'Alonso', 'Gutiérrez',
    'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Ramírez', 'Serrano', 'Blanco', 'Molina',
    'Morales', 'Suárez', 'Ortega', 'Delgado', 'Castro', 'Ortiz', 'Rubio', 'Marín', 'Sanz', 'Núñez',
    'Iglesias', 'Medina', 'Cortés', 'Garrido', 'Castillo', 'Santos', 'Lozano', 'Guerrero', 'Cano', 'Prieto',
    'Rojas', 'Vargas', 'Mendoza', 'Acosta', 'Paredes', 'Mac Allister', 'Tagliafico', 'Otamendi', 'Dybala', 'Correa',
    'Zubimendi', 'Merino', 'Baena', 'Cucurella', 'Grimaldo', 'Le Normand', 'Oyarzabal', 'Pedraza', 'Valverde', 'Araújo',
  ],
  french: [
    'Martin', 'Bernard', 'Thomas', 'Petit', 'Robert', 'Richard', 'Durand', 'Dubois', 'Moreau', 'Laurent',
    'Simon', 'Michel', 'Lefebvre', 'Leroy', 'Roux', 'David', 'Bertrand', 'Morel', 'Fournier', 'Girard',
    'Bonnet', 'Dupont', 'Lambert', 'Fontaine', 'Rousseau', 'Vincent', 'Muller', 'Lefèvre', 'Faure', 'Andre',
    'Mercier', 'Blanc', 'Guérin', 'Boyer', 'Garnier', 'Chevalier', 'François', 'Legrand', 'Gauthier', 'Garcia',
    'Saliba', 'Camavinga', 'Tchouaméni', 'Dembélé', 'Koundé', 'Konaté', 'Upamecano', 'Maignan', 'Thuram', 'Griezmann',
    'Koné', 'Diallo', 'Traoré', 'Koulibaly', 'Mendy', 'Sarr', 'Ndiaye', 'Gueye', 'Hakimi', 'Ziyech',
    'Barcola', 'Zaïre-Emery', 'Doué', 'Olise', 'Cherki', 'Lukeba', 'Gusto', 'Fofana', 'Kolo Muani', 'Clauss',
  ],
  italian: [
    'Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco',
    'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti',
    'Barbieri', 'Fontana', 'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferrara', 'Galli', 'Martini', 'Leone',
    'Longo', 'Gentile', 'Martinelli', 'Vitale', 'Lombardo', 'Serra', 'Coppola', 'De Santis', 'D’Angelo', 'Marchetti',
    'Barella', 'Bastoni', 'Chiesa', 'Tonali', 'Donnarumma', 'Dimarco', 'Calafiori', 'Frattesi', 'Raspadori', 'Scamacca',
    'Locatelli', 'Pellegrini', 'Buongiorno', 'Bellanova', 'Cambiaso', 'Retegui', 'Zaccagni', 'Orsolini', 'Udogie', 'Vicario',
  ],
  german: [
    'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann',
    'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann',
    'Braun', 'Krüger', 'Hofmann', 'Hartmann', 'Lange', 'Schmitt', 'Werner', 'Schmitz', 'Krause', 'Meier',
    'Lehmann', 'Schmid', 'Schulze', 'Maier', 'Köhler', 'Herrmann', 'König', 'Walter', 'Mayer', 'Huber',
    'Wirtz', 'Musiala', 'Kimmich', 'Brandt', 'Havertz', 'Rüdiger', 'Tah', 'Schlotterbeck', 'Füllkrug', 'Gündoğan',
    'Andrich', 'Mittelstädt', 'Raum', 'Henrichs', 'Beier', 'Undav', 'Pavlovic', 'Adeyemi', 'Sabitzer', 'Laimer',
  ],
  dutch_belgian: [
    'De Jong', 'Jansen', 'De Vries', 'Van den Berg', 'Van Dijk', 'Bakker', 'Janssen', 'Visser', 'Smit', 'Meijer',
    'De Boer', 'Mulder', 'De Groot', 'Bos', 'Vos', 'Peters', 'Hendriks', 'Van Leeuwen', 'Dekker', 'Brouwer',
    'De Wit', 'Dijkstra', 'Smits', 'De Graaf', 'Van der Meer', 'Van der Linden', 'Kok', 'Vermeer', 'Koopman', 'Schouten',
    'De Bruyne', 'Lukaku', 'Courtois', 'Tielemans', 'Doku', 'Trossard', 'Onana', 'Openda', 'De Ketelaere', 'Vertonghen',
    'Reijnders', 'Gravenberch', 'Frimpong', 'Gakpo', 'Simons', 'Timber', 'Van de Ven', 'Hato', 'Zirkzee', 'Brobbey',
    'Bakayoko', 'Debast', 'Theate', 'Faes', 'Casteels', 'Vermeeren', 'Mangala', 'Meunier', 'Castagne', 'Mertens',
  ],
  portuguese_brazilian: [
    'Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Jesus', 'Sousa',
    'Fernandes', 'Gonçalves', 'Gomes', 'Lopes', 'Marques', 'Alves', 'Almeida', 'Ribeiro', 'Pinto', 'Carvalho',
    'Teixeira', 'Moreira', 'Correia', 'Mendes', 'Nunes', 'Soares', 'Vieira', 'Monteiro', 'Cardoso', 'Rocha',
    'Dias', 'Cancelo', 'Leão', 'Neves', 'Vitinha', 'Palhinha', 'Guimarães', 'Paquetá', 'Magalhães', 'Militão',
    'Inácio', 'Dalot', 'Semedo', 'Neto', 'Trincão', 'Ramos', 'Conceição', 'Bento', 'Bremer', 'Vanderson',
    'Martinelli', 'Rodrygo', 'Savinho', 'Estêvão', 'Gerson', 'Ederson', 'Alisson', 'Cunha', 'João Pedro', 'Murillo',
  ],
  nordic_eastern: [
    'Haaland', 'Ødegaard', 'Nusa', 'Sørloth', 'Berge', 'Ajer', 'Lindelöf', 'Isak', 'Kulusevski', 'Gyökeres',
    'Eriksen', 'Højlund', 'Schmeichel', 'Christensen', 'Andersen', 'Mæhle', 'Jensen', 'Nielsen', 'Hansen', 'Larsen',
    'Modrić', 'Kovačić', 'Gvardiol', 'Brozović', 'Perišić', 'Lewandowski', 'Zieliński', 'Szczęsny', 'Zalewski', 'Kiwior',
    'Vlahović', 'Mitrović', 'Milinković-Savić', 'Tadić', 'Škriniar', 'Lobotka', 'Oblak', 'Šeško', 'Szoboszlai', 'Kerkez',
    'Bobb', 'Ryerson', 'Bergvall', 'Larsson', 'Elanga', 'Damsgaard', 'Wind', 'Šutalo', 'Majer', 'Sucic',
    'Mudryk', 'Zinchenko', 'Dovbyk', 'Sudakov', 'Trubin', 'Dragusin', 'Stanciu', 'Souček', 'Schick', 'Krejčí',
  ],
  asian_mena: [
    'Mitoma', 'Kubo', 'Tanaka', 'Sato', 'Suzuki', 'Takahashi', 'Watanabe', 'Ito', 'Nakamura', 'Kobayashi',
    'Endo', 'Tomiyasu', 'Doan', 'Ueda', 'Maeda', 'Minamino', 'Son', 'Kim', 'Lee', 'Hwang',
    'Al-Dosari', 'Al-Shahrani', 'Al-Buraikan', 'Al-Tambakti', 'Al-Dawsari', 'Al-Shehri', 'Salah', 'Marmoush', 'Elneny', 'Trezeguet',
    'Taremi', 'Azmoun', 'Jahanbakhsh', 'Chhetri', 'Jhingan', 'Thapa', 'Yılmaz', 'Demir', 'Çalhanoğlu', 'Güler',
    'Kamada', 'Sugawara', 'Itakura', 'Furuhashi', 'Kang', 'Bae', 'Paik', 'Aktürkoğlu', 'Kökçü', 'Kadıoğlu',
  ],
  african: [
    'Osimhen', 'Lookman', 'Ndidi', 'Iwobi', 'Chukwueze', 'Boniface', 'Bassey', 'Aina', 'Onyeka', 'Sanusi',
    'Kudus', 'Partey', 'Ayew', 'Williams', 'Semenyo', 'Salisu', 'Lamptey', 'Mensah', 'Issahaku', 'Nuamah',
    'Guirassy', 'Keïta', 'Bissouma', 'Sangaré', 'Kessié', 'Adingra', 'Haller', 'Ndicka', 'Boly', 'Kossounou',
    'Mbeumo', 'Anguissa', 'Onana', 'Aboubakar', 'Choupo-Moting', 'Tau', 'Foster', 'Mokoena', 'Zwane', 'Bennacer',
  ],
  american: [
    'Pulisic', 'McKennie', 'Adams', 'Reyna', 'Balogun', 'Robinson', 'Musah', 'Aaronson', 'Pepi', 'Tillman',
    'Weah', 'Turner', 'Zimmerman', 'Dest', 'Cardoso', 'Sargent', 'Davies', 'David', 'Eustáquio', 'Larin',
    'Buchanan', 'Johnston', 'Giménez', 'Lozano', 'Jiménez', 'Álvarez', 'Vásquez', 'Montes', 'Pineda', 'Vega',
    'Scally', 'Tessmann', 'Richards', 'Trusty', 'Ream', 'Koné', 'Bombito', 'Cornelius', 'Quiñones', 'Chávez',
  ],
};

export const FIRST_NAMES: string[] = Array.from(
  new Set(Object.values(FIRST_NAMES_BY_REGION).flat())
);
export const LAST_NAMES: string[] = Array.from(
  new Set(Object.values(LAST_NAMES_BY_REGION).flat())
);

const NATIONALITY_TO_REGION: Record<string, string> = {
  England: 'british',
  Scotland: 'british',
  Wales: 'british',
  'Northern Ireland': 'british',
  Ireland: 'british',
  Australia: 'british',
  'New Zealand': 'british',
  Spain: 'spanish',
  Argentina: 'spanish',
  Uruguay: 'spanish',
  Colombia: 'spanish',
  Chile: 'spanish',
  Paraguay: 'spanish',
  Peru: 'spanish',
  Ecuador: 'spanish',
  Venezuela: 'spanish',
  France: 'french',
  Morocco: 'french',
  Senegal: 'french',
  Algeria: 'french',
  Tunisia: 'french',
  Mali: 'french',
  'Ivory Coast': 'african',
  Cameroon: 'african',
  Nigeria: 'african',
  Ghana: 'african',
  'South Africa': 'african',
  Guinea: 'african',
  'DR Congo': 'african',
  Italy: 'italian',
  Germany: 'german',
  Austria: 'german',
  Switzerland: 'german',
  Netherlands: 'dutch_belgian',
  Belgium: 'dutch_belgian',
  Portugal: 'portuguese_brazilian',
  Brazil: 'portuguese_brazilian',
  Norway: 'nordic_eastern',
  Sweden: 'nordic_eastern',
  Denmark: 'nordic_eastern',
  Croatia: 'nordic_eastern',
  Serbia: 'nordic_eastern',
  Poland: 'nordic_eastern',
  Ukraine: 'nordic_eastern',
  'Czech Republic': 'nordic_eastern',
  Romania: 'nordic_eastern',
  Hungary: 'nordic_eastern',
  Greece: 'nordic_eastern',
  Russia: 'nordic_eastern',
  Japan: 'asian_mena',
  'South Korea': 'asian_mena',
  'Saudi Arabia': 'asian_mena',
  Turkey: 'asian_mena',
  Egypt: 'asian_mena',
  Iran: 'asian_mena',
  India: 'asian_mena',
  China: 'asian_mena',
  USA: 'american',
  Canada: 'american',
  Mexico: 'american',
};

export function generatePlayerName(nationality: string, usedNames?: Set<string>): string {
  const region = NATIONALITY_TO_REGION[nationality];
  const regFirsts = region ? FIRST_NAMES_BY_REGION[region] : undefined;
  const regLasts = region ? LAST_NAMES_BY_REGION[region] : undefined;

  for (let attempt = 0; attempt < 8; attempt++) {
    let first: string;
    let last: string;

    if (regFirsts && regLasts) {
      const mixRoll = Math.random();
      if (mixRoll < 0.8) {
        // ~80% same-region heritage
        first = pick(regFirsts);
        last = pick(regLasts);
      } else if (mixRoll < 0.9) {
        // ~10% regional first name + cross-nation last name (interracial/multicultural heritage)
        first = pick(regFirsts);
        last = pick(LAST_NAMES);
      } else if (mixRoll < 0.97) {
        // ~7% cross-nation first name + regional last name
        first = pick(FIRST_NAMES);
        last = pick(regLasts);
      } else {
        // ~3% full cross-nation mix
        first = pick(FIRST_NAMES);
        last = pick(LAST_NAMES);
      }
    } else {
      first = pick(FIRST_NAMES);
      last = pick(LAST_NAMES);
    }

    const full = `${first} ${last}`;
    if (!usedNames || !usedNames.has(full)) {
      usedNames?.add(full);
      return full;
    }
  }

  const fallback = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
  usedNames?.add(fallback);
  return fallback;
}
