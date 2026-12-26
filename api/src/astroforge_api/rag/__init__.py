"""The classical texts Ask can search: licensed sources only, cut into passages with their chapter and verse.

- ``sources`` and ``licences``: ``library/sources.yaml`` read, and refused where the licence isn't allowed;
- ``loaders`` and ``chunking``: each source's sections, and the passages;
- ``review``: passages with views of their time, marked or held back;
- ``embeddings`` and ``memory``: the search;
- ``citations``: an answer may only point at a passage that was found for it.
"""
